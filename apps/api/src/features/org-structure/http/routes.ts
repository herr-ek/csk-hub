import { createRoute, z } from "@hono/zod-openapi"
import { commandResponses, errorResponses, jsonBody, jsonResponse, requireMember } from "@/core/http"
import { cancelPreparedAppointment, endAppointment } from "../appointments"
import { cskToday } from "../effective-reads"
import { changeVoice, endMembership, placeSinger } from "../membership"
import { getOrgAttention, loadBoard, loadChoirPositions, loadChoirs } from "../read-models/rosters"
import { fillPosition } from "../year-commands"
import { registerGroupRoutes } from "./group-routes"
import { registerHistoryRoutes } from "./history-routes"
import {
  createOrganisationRouter,
  dayAfter,
  organisationManager,
  organisationYear,
  permissionsOf,
  readFailures,
  runCommand,
  userId,
  yearQuery
} from "./organisation"
import {
  ChoirStructureSchema,
  day,
  GroupTypeSchema,
  HelperNoticesSchema,
  OrganisationPermissionsSchema,
  organisationViolations,
  PersonSchema,
  PositionCodeSchema,
  PositionSlotSchema,
  VoiceDivisionSchema,
  yearContextFields
} from "./schemas"

const endAppointments = z
  .boolean()
  .optional()
  .openapi({ description: "Also end the Positions that need the participation; set only after naming them." })

const choirParams = z.object({ choirId: z.uuid() })
const singerParams = choirParams.extend({ userId })

const DependentAppointmentSchema = z
  .object({
    userId: z.string(),
    positionCode: PositionCodeSchema,
    contextGroupId: z.string(),
    contextType: GroupTypeSchema,
    choirId: z.string().nullable()
  })
  .openapi("DependentAppointment", {
    description: "A current or planned appointment that ends with a singer's place in their Choir or Section."
  })

/** The organisation's Admin pages, mounted under `/api/v1`. */
export const orgStructureRouter = createOrganisationRouter()

orgStructureRouter.openapi(
  createRoute({
    method: "get",
    middleware: requireMember,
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
  async (c) => {
    const { authorization } = c.var
    authorization.requirePermission({ action: "admin.access" })
    const attention = authorization.can({ action: "org.manage" })
      ? await getOrgAttention(c.var.services.database)
      : null
    return c.json({ attention }, 200)
  }
)

orgStructureRouter.use("/organisation/*", requireMember, organisationManager)

registerGroupRoutes(orgStructureRouter)
registerHistoryRoutes(orgStructureRouter)

orgStructureRouter.openapi(
  createRoute({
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
  async (c) => c.json({ ...(await loadChoirs(c.var.services.database)), permissions: permissionsOf(c) }, 200)
)

orgStructureRouter.openapi(
  createRoute({
    method: "get",
    path: "/organisation/board",
    operationId: "getBoardRoster",
    summary: "The Board's Positions in one Organisational year.",
    tags: ["org-structure"],
    request: { query: yearQuery },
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
      400: errorResponses[400],
      ...readFailures
    }
  }),
  async (c) =>
    c.json(
      { ...(await loadBoard(c.var.services.database, c.req.valid("query").year)), permissions: permissionsOf(c) },
      200
    )
)

orgStructureRouter.openapi(
  createRoute({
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
  async (c) => c.json({ ...(await loadChoirPositions(c.var.services.database)), permissions: permissionsOf(c) }, 200)
)

orgStructureRouter.openapi(
  createRoute({
    method: "post",
    path: "/organisation/choirs/{choirId}/singers",
    operationId: "placeSinger",
    summary: "Places a singer in the Choir's Section that sings their Voice, joining the Choir if need be.",
    tags: ["org-structure"],
    request: {
      params: choirParams,
      ...jsonBody(z.object({ userId, voice: VoiceDivisionSchema, startDate: day() }).openapi("SingerPlacementInput"))
    },
    responses: { ...commandResponses("Placed."), 409: organisationViolations }
  }),
  async (c) => {
    const { choirId } = c.req.valid("param")
    const input = c.req.valid("json")
    return runCommand(c, (database) => placeSinger(database, { ...input, choirId }))
  }
)

orgStructureRouter.openapi(
  createRoute({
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
    responses: { ...commandResponses("Changed."), 409: organisationViolations }
  }),
  async (c) => {
    const { choirId, userId } = c.req.valid("param")
    const { voice, startDate, endAppointments } = c.req.valid("json")
    return runCommand(c, (database) =>
      changeVoice(database, { userId, choirId, voice, date: startDate, endAppointments: endAppointments === true })
    )
  }
)

orgStructureRouter.openapi(
  createRoute({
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
    responses: { ...commandResponses("Left."), 409: organisationViolations }
  }),
  async (c) => {
    const { choirId, userId } = c.req.valid("param")
    const { lastDay, endAppointments } = c.req.valid("json")
    return runCommand(c, (database) =>
      endMembership(database, {
        userId,
        groupId: choirId,
        endDate: dayAfter(lastDay),
        endAppointments: endAppointments === true
      })
    )
  }
)

orgStructureRouter.openapi(
  createRoute({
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
    responses: { ...commandResponses("Filled."), 409: organisationViolations }
  }),
  async (c) => {
    const { lastDay, ...input } = c.req.valid("json")
    return runCommand(c, (database) =>
      fillPosition(database, { ...input, endDate: lastDay ? dayAfter(lastDay) : undefined })
    )
  }
)

orgStructureRouter.openapi(
  createRoute({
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
    responses: { ...commandResponses("Ended."), 409: organisationViolations }
  }),
  async (c) => {
    const { appointmentId } = c.req.valid("param")
    const { lastDay } = c.req.valid("json")
    return runCommand(c, (database) =>
      lastDay
        ? endAppointment(database, { appointmentId, endDate: dayAfter(lastDay) })
        : cancelPreparedAppointment(database, { appointmentId, today: cskToday() })
    )
  }
)
