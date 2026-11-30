import { SHORT_TEXT_MAX_LENGTH } from "@csk-hub/shared/features/events/limits"
import { createRoute, z } from "@hono/zod-openapi"
import { type ApiRouter, commandResponses, domainError, errorResponses, jsonBody, jsonResponse } from "@/core/http"
import { listAbsenceReasons } from "../read-models/absence-reasons/query"
import { archiveAbsenceReason, createAbsenceReason, renameAbsenceReason } from "../responses"
import { administrator, refused } from "./context"
import { commandFailures, violations } from "./schemas"

const AbsenceReasonsSchema = z
  .object({
    items: z.array(z.object({ id: z.string(), label: z.string(), active: z.boolean(), responseCount: z.int() }))
  })
  .openapi("AbsenceReasons", { description: "Active ones first." })

const labelBody = z.object({ label: z.string().max(SHORT_TEXT_MAX_LENGTH) }).openapi("AbsenceReasonInput")

const reasonIdParams = z.object({ reasonId: z.uuid() })

export function registerAbsenceReasonRoutes(router: ApiRouter) {
  router.openapi(
    createRoute({
      method: "get",
      path: "/events/absence-reasons",
      operationId: "listAbsenceReasons",
      summary: "Every Absence reason with how many Responses give it. Admin-only.",
      tags: ["events"],
      responses: {
        200: jsonResponse("The Absence reasons.", AbsenceReasonsSchema),
        401: errorResponses[401],
        403: errorResponses[403]
      }
    }),
    async (c) => {
      const access = await administrator(c)
      return c.json({ items: await listAbsenceReasons(access) }, 200)
    }
  )

  router.openapi(
    createRoute({
      method: "post",
      path: "/events/absence-reasons",
      operationId: "createAbsenceReason",
      summary: "Adds an Absence reason. Labels are unique among active ones. Admin-only.",
      tags: ["events"],
      request: jsonBody(labelBody),
      responses: {
        201: jsonResponse("The new Absence reason.", z.object({ id: z.string() }).openapi("CreatedAbsenceReason")),
        ...commandFailures
      }
    }),
    async (c) => {
      const { database } = await administrator(c)
      const result = await createAbsenceReason(database, c.req.valid("json"))
      if (!result.success) return domainError(c, result.error)
      return c.json({ id: result.data.id }, 201)
    }
  )

  router.openapi(
    createRoute({
      method: "put",
      path: "/events/absence-reasons/{reasonId}",
      operationId: "renameAbsenceReason",
      summary: "Renames an active Absence reason; Responses giving it show the new label. Admin-only.",
      tags: ["events"],
      request: { params: reasonIdParams, ...jsonBody(labelBody) },
      responses: { ...commandResponses("Saved."), 409: violations }
    }),
    async (c) => {
      const { database } = await administrator(c)
      const result = await renameAbsenceReason(database, c.req.valid("param").reasonId, c.req.valid("json"))
      return refused(c, result) ?? c.body(null, 204)
    }
  )

  router.openapi(
    createRoute({
      method: "post",
      path: "/events/absence-reasons/{reasonId}/archive",
      operationId: "archiveAbsenceReason",
      summary: "Archives an Absence reason: Responses keep it, it is no longer offered. Admin-only.",
      tags: ["events"],
      request: { params: reasonIdParams },
      responses: { ...commandResponses("Archived."), 409: violations }
    }),
    async (c) => {
      const { database } = await administrator(c)
      return refused(c, await archiveAbsenceReason(database, c.req.valid("param").reasonId)) ?? c.body(null, 204)
    }
  )
}
