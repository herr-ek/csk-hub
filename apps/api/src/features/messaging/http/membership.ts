import { createRoute, z } from "@hono/zod-openapi"
import { type createRouter, errorResponses, jsonBody, jsonResponse } from "@/core/http"
import { addGroupConversationMembers, leaveGroupConversation, renameGroupConversation } from "../group-conversations"
import { ConversationRefSchema, caller, conversationId, conversationParams } from "./context"
import { failures } from "./errors"

export function registerMembershipRoutes(router: ReturnType<typeof createRouter>) {
  router
    .openapi(
      createRoute({
        method: "post",
        path: "/conversations/{conversationId}/members",
        operationId: "addGroupConversationMembers",
        summary: "Adds members to a Group Conversation the caller belongs to.",
        tags: ["messaging"],
        request: { params: conversationParams, ...jsonBody(z.object({ memberIds: z.array(z.string()).min(1) })) },
        responses: {
          200: jsonResponse("The Conversation.", ConversationRefSchema),
          401: errorResponses[401],
          ...failures(400, 403, 404, 409)
        }
      }),
      async (c) => {
        const { context } = await caller(c)
        const result = await addGroupConversationMembers(
          { conversationId: conversationId(c), memberIds: c.req.valid("json").memberIds },
          context
        )
        c.var.services.scheduleDelivery()
        return c.json(result, 200)
      }
    )
    .openapi(
      createRoute({
        method: "put",
        path: "/conversations/{conversationId}/name",
        operationId: "renameGroupConversation",
        summary: "Renames a Group Conversation the caller belongs to.",
        tags: ["messaging"],
        request: { params: conversationParams, ...jsonBody(z.object({ name: z.string() })) },
        responses: {
          200: jsonResponse("The Conversation.", ConversationRefSchema),
          401: errorResponses[401],
          ...failures(400, 403, 404)
        }
      }),
      async (c) => {
        const { context } = await caller(c)
        const result = await renameGroupConversation(
          { conversationId: conversationId(c), name: c.req.valid("json").name },
          context
        )
        c.var.services.scheduleDelivery()
        return c.json(result, 200)
      }
    )
    .openapi(
      createRoute({
        method: "post",
        path: "/conversations/{conversationId}/leave",
        operationId: "leaveGroupConversation",
        summary: "Leaves a Group Conversation. History up to departure stays visible, read-only.",
        tags: ["messaging"],
        request: { params: conversationParams },
        responses: {
          200: jsonResponse("The Conversation.", ConversationRefSchema),
          401: errorResponses[401],
          ...failures(403, 404)
        }
      }),
      async (c) => {
        const { context } = await caller(c)
        const result = await leaveGroupConversation(conversationId(c), context)
        c.var.services.scheduleDelivery()
        return c.json(result, 200)
      }
    )
}
