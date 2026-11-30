import { POSITION_DEFINITIONS } from "@csk-hub/shared/core/org-structure"
import { createRoute, z } from "@hono/zod-openapi"
import { commandResponses, errorResponses, jsonBody, jsonResponse } from "@/core/http"
import { appointPosition, correctAnnualAppointment, correctFluidAppointment } from "../appointments"
import { addDirectMembership, correctDirectMembership } from "../direct-membership"
import { cskToday } from "../effective-reads"
import { getGroupHistory } from "../read-models/group-history"
import {
  dayAfter,
  type OrganisationRouter,
  organisationYear,
  permissionsOf,
  readFailures,
  runCommand,
  userId
} from "./organisation"
import {
  day,
  GroupHistoryFields,
  OrganisationPermissionsSchema,
  organisationViolations,
  PositionCodeSchema,
  VoiceDivisionSchema,
  VoiceFamilySchema
} from "./schemas"

/* Group history: reading it, and recording or correcting past, present and planned participation. */

const groupParams = z.object({ groupId: z.uuid() })

const membershipFields = {
  startDate: day(),
  lastDay: day().optional().openapi({ description: "Inclusive. Without it the membership has no end." }),
  voice: VoiceDivisionSchema.optional(),
  voiceFamily: VoiceFamilySchema.optional()
}

const tenureFields = {
  userId,
  positionCode: PositionCodeSchema,
  contextGroupId: z.uuid(),
  organisationYear: organisationYear.optional(),
  startDate: day(),
  lastDay: day().optional().openapi({ description: "Inclusive." })
}

const routes = {
  getGroupHistory: createRoute({
    method: "get",
    path: "/organisation/groups/{groupId}/history",
    operationId: "getGroupHistory",
    summary: "A Group's past, present and planned participation.",
    tags: ["org-structure"],
    request: { params: groupParams },
    responses: {
      200: jsonResponse(
        "The history.",
        z
          .object({ today: day(), ...GroupHistoryFields, permissions: OrganisationPermissionsSchema })
          .openapi("GroupHistory")
      ),
      400: errorResponses[400],
      ...readFailures,
      404: errorResponses[404]
    }
  }),
  recordMembership: createRoute({
    method: "post",
    path: "/organisation/groups/{groupId}/memberships",
    operationId: "recordMembership",
    summary: "Records a past, current or planned membership of a Group.",
    tags: ["org-structure"],
    request: {
      params: groupParams,
      ...jsonBody(z.object({ userId, ...membershipFields }).openapi("MembershipRecord"))
    },
    responses: { ...commandResponses("Recorded."), 409: organisationViolations }
  }),
  correctMembership: createRoute({
    method: "put",
    path: "/organisation/memberships/{membershipId}",
    operationId: "correctMembership",
    summary: "Corrects a mistaken membership record, keeping its identity.",
    description: "Only a Section membership can move, to another Section of the same Choir.",
    tags: ["org-structure"],
    request: {
      params: z.object({ membershipId: z.uuid() }),
      ...jsonBody(z.object({ groupId: z.uuid(), ...membershipFields }).openapi("MembershipCorrection"))
    },
    responses: { ...commandResponses("Corrected."), 409: organisationViolations }
  }),
  recordAppointment: createRoute({
    method: "post",
    path: "/organisation/appointments",
    operationId: "recordAppointment",
    summary: "Records a tenure of a Position, only where nobody else is recorded.",
    description: "The year is read only for an annual Position.",
    tags: ["org-structure"],
    request: jsonBody(z.object(tenureFields).openapi("TenureRecord")),
    responses: { ...commandResponses("Recorded."), 409: organisationViolations }
  }),
  correctAppointment: createRoute({
    method: "put",
    path: "/organisation/appointments/{appointmentId}",
    operationId: "correctAppointment",
    summary: "Corrects a mistaken tenure, keeping its identity.",
    description: "An annual tenure needs its year and last day.",
    tags: ["org-structure"],
    request: {
      params: z.object({ appointmentId: z.uuid() }),
      ...jsonBody(z.object(tenureFields).openapi("TenureCorrection"))
    },
    responses: { ...commandResponses("Corrected."), 409: organisationViolations }
  })
}

export function registerHistoryRoutes(router: OrganisationRouter) {
  router.openapi(routes.getGroupHistory, async (c) => {
    const today = cskToday()
    const history = await getGroupHistory(c.var.services.database, c.req.valid("param").groupId, today)
    if (!history) return c.json({ code: "NOT_FOUND" as const }, 404)
    return c.json({ today, ...history, permissions: permissionsOf(c) }, 200)
  })

  router.openapi(routes.recordMembership, async (c) => {
    const { groupId } = c.req.valid("param")
    const { lastDay, ...input } = c.req.valid("json")
    return runCommand(c, (database) =>
      addDirectMembership(database, { ...input, groupId, endDate: lastDay ? dayAfter(lastDay) : undefined })
    )
  })

  router.openapi(routes.correctMembership, async (c) => {
    const { membershipId } = c.req.valid("param")
    const { lastDay, ...input } = c.req.valid("json")
    return runCommand(c, (database) =>
      correctDirectMembership(database, { ...input, membershipId, endDate: lastDay ? dayAfter(lastDay) : null })
    )
  })

  router.openapi(routes.recordAppointment, async (c) => {
    const { lastDay, organisationYear, ...input } = c.req.valid("json")
    const annual = POSITION_DEFINITIONS[input.positionCode].endPolicy === "annual"
    return runCommand(c, (database) =>
      appointPosition(database, {
        ...input,
        organisationYear: annual ? organisationYear : undefined,
        endDate: lastDay ? dayAfter(lastDay) : undefined
      })
    )
  })

  router.openapi(routes.correctAppointment, async (c) => {
    const { appointmentId } = c.req.valid("param")
    const { lastDay, organisationYear, ...input } = c.req.valid("json")
    const endDate = lastDay ? dayAfter(lastDay) : null
    return runCommand(c, async (database) => {
      if (POSITION_DEFINITIONS[input.positionCode].endPolicy === "fluid")
        return correctFluidAppointment(database, { ...input, appointmentId, endDate })
      if (organisationYear === undefined || endDate === null) return { success: false, error: "period-conflict" }
      return correctAnnualAppointment(database, { ...input, appointmentId, organisationYear, endDate })
    })
  })
}
