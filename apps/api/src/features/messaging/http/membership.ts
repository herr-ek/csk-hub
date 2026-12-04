import { createRoute, z } from "@hono/zod-openapi"
import { createRouter, errorResponses, jsonBody, jsonResponse, requireMember } from "@/core/http"
import { addGroupConversationMembers, leaveGroupConversation, renameGroupConversation } from "../group-conversations"
import { ConversationRefSchema, conversationParams, messagingContext } from "./context"
import { conversationNotFound, failures } from "./errors"

const addGroupConversationMembersRoute = createRoute({
  method: "post",
  middleware: requireMember,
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
})

const renameGroupConversationRoute = createRoute({
  method: "put",
  middleware: requireMember,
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
})

const leaveGroupConversationRoute = createRoute({
  method: "post",
  middleware: requireMember,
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
})

/** A Group Conversation's members and name. */
export const conversationMembershipRouter = createRouter({ invalidParams: conversationNotFound })
  .openapi(addGroupConversationMembersRoute, async (c) => {
    const context = messagingContext(c.var.services.database, c.var.actor, c.var.authorization)
    const result = await addGroupConversationMembers(context, {
      conversationId: c.req.valid("param").conversationId,
      memberIds: c.req.valid("json").memberIds
    })
    c.var.services.scheduleDelivery()
    return c.json(result, 200)
  })
  .openapi(renameGroupConversationRoute, async (c) => {
    const context = messagingContext(c.var.services.database, c.var.actor, c.var.authorization)
    const result = await renameGroupConversation(context, {
      conversationId: c.req.valid("param").conversationId,
      name: c.req.valid("json").name
    })
    c.var.services.scheduleDelivery()
    return c.json(result, 200)
  })
  .openapi(leaveGroupConversationRoute, async (c) => {
    const context = messagingContext(c.var.services.database, c.var.actor, c.var.authorization)
    const result = await leaveGroupConversation(context, c.req.valid("param").conversationId)
    c.var.services.scheduleDelivery()
    return c.json(result, 200)
  })
