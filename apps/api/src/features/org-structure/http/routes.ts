import { type OrgStructureResult, shiftDate } from "@csk-hub/shared/core/org-structure"
import { createRoute, z } from "@hono/zod-openapi"
import type { Context } from "hono"
import { createMiddleware } from "hono/factory"
import { createAuthorization, type RequestAuthorization } from "@/core/authz/authorization"
import type { AuthorizationActor } from "@/core/authz/model"
import {
  type ApiEnv,
  commandDone,
  createRouter,
  domainError,
  errorResponses,
  jsonBody,
  jsonResponse
} from "@/core/http"
import { cancelPreparedAppointment, endAppointment } from "../appointments"
import { cskToday } from "../effective-reads"
import { changeVoice, endMembership, placeSinger } from "../membership"
import type { OrgStructureTransaction } from "../operation"
import { getOrgAttention, loadBoard, loadChoirPositions, loadChoirs } from "../read-models/rosters"
import { fillPosition } from "../year-commands"
import {
  ChoirStructureSchema,
  DependentAppointmentSchema,
  day,
  HelperNoticesSchema,
  OrganisationPermissionsSchema,
  organisationViolations,
  PersonSchema,
  PositionCodeSchema,
  PositionSlotSchema,
  VoiceDivisionSchema,
  yearContextFields
} from "./schemas"

/** What the `/organisation/*` guard hands each handler: the Admin it let through. */
type OrganisationEnv = ApiEnv & {
  Variables: ApiEnv["Variables"] & {
    organisation: { actor: AuthorizationActor; authorization: RequestAuthorization }
  }
}

const userId = z.string().trim().min(1)
const organisationYear = z.int().min(1000).max(9998)
const endAppointments = z
  .boolean()
  .optional()
  .openapi({ description: "Also end the Positions that need the participation; set only after naming them." })

const readFailures = { 401: errorResponses[401], 403: errorResponses[403] }
const commandFailures = {
  400: errorResponses[400],
  401: errorResponses[401],
  403: errorResponses[403],
  409: organisationViolations
}

const choirParams = z.object({ choirId: z.uuid() })
const singerParams = choirParams.extend({ userId })

const routes = {
  getAdminOverview: createRoute({
    method: "get",
    path: "/admin/overview",
    operationId: "getAdminOverview",
    summary: "What the Admin overview shows beside its links: what needs attention this year.",
    tags: ["org-structure"],
    responses: {
      200: jsonResponse(
        "The overview.",
        z
          .object({
            attention: z
              .object({
                unplaced: z.int().openapi({ description: "Active Users in no Choir and not about to join one." }),
                board: z.int().openapi({ description: "Vacant Board Positions." }),
                choirPositions: z.int().openapi({ description: "Vacant Choir and Section Positions." }),
                committees: z
                  .int()
                  .openapi({ description: "Vacant committee Positions and missing Voice families or Choirs." })
              })
              .nullable()
              .openapi({ description: "Null for an Admin who may not manage the organisation." })
          })
          .openapi("AdminOverview")
      ),
      ...readFailures
    }
  }),
  getChoirsRoster: createRoute({
    method: "get",
    path: "/organisation/choirs",
    operationId: "getChoirsRoster",
    summary: "Every singer by Choir and Section, for the Choirs and voices page.",
    tags: ["org-structure"],
    responses: {
      200: jsonResponse(
        "The Choirs.",
        z
          .object({
            today: day(),
            choirs: z.array(ChoirStructureSchema),
            people: z.array(PersonSchema),
            dependents: z.array(DependentAppointmentSchema),
            permissions: OrganisationPermissionsSchema
          })
          .openapi("ChoirsRoster")
      ),
      ...readFailures
    }
  }),
  getBoardRoster: createRoute({
    method: "get",
    path: "/organisation/board",
    operationId: "getBoardRoster",
    summary: "The Board's Positions in one Organisational year.",
    tags: ["org-structure"],
    request: {
      query: z.object({
        year: z
          .string()
          .optional()
          .openapi({ description: "Defaults to the current year, as does a year out of reach." })
      })
    },
    responses: {
      200: jsonResponse(
        "The Board.",
        z
          .object({
            ...yearContextFields,
            slots: z.array(PositionSlotSchema),
            helpers: HelperNoticesSchema,
            permissions: OrganisationPermissionsSchema
          })
          .openapi("BoardRoster")
      ),
      ...readFailures
    }
  }),
  getChoirPositionsRoster: createRoute({
    method: "get",
    path: "/organisation/choir-positions",
    operationId: "getChoirPositionsRoster",
    summary: "Each Choir's Positions, the annual ones for this year and next, and the Stämföräldrar.",
    tags: ["org-structure"],
    responses: {
      200: jsonResponse(
        "The Choir Positions.",
        z
          .object({
            ...yearContextFields,
            choirs: z.array(ChoirStructureSchema),
            slots: z.array(PositionSlotSchema).openapi({ description: "This year's." }),
            nextSlots: z.array(PositionSlotSchema).openapi({ description: "Next year's annual ones." }),
            parents: z
              .array(PositionSlotSchema)
              .openapi({ description: "Those that grant the Parents' meeting, the Board's included." }),
            helpers: HelperNoticesSchema,
            nextHelpers: HelperNoticesSchema,
            permissions: OrganisationPermissionsSchema
          })
          .openapi("ChoirPositionsRoster")
      ),
      ...readFailures
    }
  }),
  placeSinger: createRoute({
    method: "post",
    path: "/organisation/choirs/{choirId}/singers",
    operationId: "placeSinger",
    summary: "Places a singer in the Choir's Section that sings their Voice, joining the Choir if need be.",
    tags: ["org-structure"],
    request: {
      params: choirParams,
      ...jsonBody(z.object({ userId, voice: VoiceDivisionSchema, startDate: day() }).openapi("SingerPlacementInput"))
    },
    responses: { 204: { description: "Placed." }, ...commandFailures }
  }),
  changeSingerVoice: createRoute({
    method: "put",
    path: "/organisation/choirs/{choirId}/singers/{userId}/voice",
    operationId: "changeSingerVoice",
    summary: "Changes a singer's Voice in the Choir from a day, moving them to another Section if it sings it.",
    tags: ["org-structure"],
    request: {
      params: singerParams,
      ...jsonBody(
        z.object({ voice: VoiceDivisionSchema, startDate: day(), endAppointments }).openapi("SingerVoiceChange")
      )
    },
    responses: { 204: { description: "Changed." }, ...commandFailures }
  }),
  leaveChoir: createRoute({
    method: "post",
    path: "/organisation/choirs/{choirId}/singers/{userId}/leave",
    operationId: "leaveChoir",
    summary: "Ends a singer's place in the Choir and its Section after their last day.",
    tags: ["org-structure"],
    request: {
      params: singerParams,
      ...jsonBody(
        z.object({ lastDay: day().openapi({ description: "Inclusive." }), endAppointments }).openapi("ChoirDeparture")
      )
    },
    responses: { 204: { description: "Left." }, ...commandFailures }
  }),
  fillPosition: createRoute({
    method: "post",
    path: "/organisation/positions",
    operationId: "fillPosition",
    summary: "Gives a Position a holder from a day, replacing whoever holds it then.",
    description:
      "An annual Position is named by its year, the first one filled in the current or next year sets up that year. Others name their Choir, Section or gig group.",
    tags: ["org-structure"],
    request: {
      ...jsonBody(
        z
          .object({
            userId,
            positionCode: PositionCodeSchema,
            contextGroupId: z.uuid().optional(),
            organisationYear: organisationYear.optional(),
            replaces: z
              .uuid()
              .optional()
              .openapi({ description: "The appointment being swapped out; a swap without it is refused." }),
            startDate: day(),
            lastDay: day()
              .optional()
              .openapi({ description: "Inclusive. Without it the tenure runs to the next holder or the year's end." })
          })
          .openapi("PositionFill")
      )
    },
    responses: { 204: { description: "Filled." }, ...commandFailures }
  }),
  endAppointment: createRoute({
    method: "post",
    path: "/organisation/appointments/{appointmentId}/end",
    operationId: "endAppointment",
    summary: "Leaves a Position vacant after a holder's last day, or removes a holder who has not begun.",
    tags: ["org-structure"],
    request: {
      params: z.object({ appointmentId: z.uuid() }),
      ...jsonBody(
        z
          .object({
            lastDay: day()
              .optional()
              .openapi({ description: "Inclusive. Without it, removes a holder who has not begun before today." })
          })
          .openapi("AppointmentEnd")
      )
    },
    responses: { 204: { description: "Ended." }, ...commandFailures }
  })
}

/**
 * Admits only those who may manage the organisation, before their input is read, as the Server
 * Actions did. Commands check again inside their transaction.
 */
const organisationManager = createMiddleware<OrganisationEnv>(async (c, next) => {
  const { authorization } = await c.var.resolveRequest()
  const actor = authorization.requirePermission({ action: "org.manage" })
  c.set("organisation", { actor, authorization })
  await next()
})

function permissionsOf(c: Context<OrganisationEnv>) {
  return { manage: c.var.organisation.authorization.can({ action: "org.manage" }) }
}

/**
 * Runs one organisation command in a transaction that first re-resolves the Admin, so a demotion
 * racing the request refuses it. A refused command answers its rule's 409.
 */
async function runCommand(
  c: Context<OrganisationEnv>,
  command: (tx: OrgStructureTransaction) => Promise<OrgStructureResult<unknown>>
) {
  const { database } = c.var
  const { actor } = c.var.organisation
  const authorization = createAuthorization({ database, readSession: async () => ({ user: { id: actor.userId } }) })
  const result = await database.transaction(async (tx) => {
    ;(await authorization.forCurrentRequest(tx)).requirePermission({ action: "org.manage" })
    return command(tx)
  })
  return result.success ? commandDone(c) : domainError(c, result.error)
}

/** Admin forms name the inclusive last day; the module stores the day after as the exclusive end. */
const dayAfter = (lastDay: string) => shiftDate(lastDay, 1)

/** The organisation's Admin pages, mounted under `/api/v1`. */
export const orgStructureRouter = createRouter<OrganisationEnv>()

orgStructureRouter.openapi(routes.getAdminOverview, async (c) => {
  const { authorization } = await c.var.resolveRequest()
  authorization.requirePermission({ action: "admin.access" })
  const attention = authorization.can({ action: "org.manage" }) ? await getOrgAttention(c.var.database) : null
  return c.json({ attention }, 200)
})

orgStructureRouter.use("/organisation/*", organisationManager)

orgStructureRouter.openapi(routes.getChoirsRoster, async (c) =>
  c.json({ ...(await loadChoirs(c.var.database)), permissions: permissionsOf(c) }, 200)
)

orgStructureRouter.openapi(routes.getBoardRoster, async (c) =>
  c.json({ ...(await loadBoard(c.var.database, c.req.valid("query").year)), permissions: permissionsOf(c) }, 200)
)

orgStructureRouter.openapi(routes.getChoirPositionsRoster, async (c) =>
  c.json({ ...(await loadChoirPositions(c.var.database)), permissions: permissionsOf(c) }, 200)
)

orgStructureRouter.openapi(routes.placeSinger, async (c) => {
  const { choirId } = c.req.valid("param")
  const input = c.req.valid("json")
  return runCommand(c, (tx) => placeSinger(tx, { ...input, choirId }))
})

orgStructureRouter.openapi(routes.changeSingerVoice, async (c) => {
  const { choirId, userId } = c.req.valid("param")
  const { voice, startDate, endAppointments } = c.req.valid("json")
  return runCommand(c, (tx) =>
    changeVoice(tx, { userId, choirId, voice, date: startDate, endAppointments: endAppointments === true })
  )
})

orgStructureRouter.openapi(routes.leaveChoir, async (c) => {
  const { choirId, userId } = c.req.valid("param")
  const { lastDay, endAppointments } = c.req.valid("json")
  return runCommand(c, (tx) =>
    endMembership(tx, {
      userId,
      groupId: choirId,
      endDate: dayAfter(lastDay),
      endAppointments: endAppointments === true
    })
  )
})

orgStructureRouter.openapi(routes.fillPosition, async (c) => {
  const { lastDay, ...input } = c.req.valid("json")
  return runCommand(c, (tx) => fillPosition(tx, { ...input, endDate: lastDay ? dayAfter(lastDay) : undefined }))
})

orgStructureRouter.openapi(routes.endAppointment, async (c) => {
  const { appointmentId } = c.req.valid("param")
  const { lastDay } = c.req.valid("json")
  return runCommand(c, (tx) =>
    lastDay
      ? endAppointment(tx, { appointmentId, endDate: dayAfter(lastDay) })
      : cancelPreparedAppointment(tx, { appointmentId, today: cskToday() })
  )
})
