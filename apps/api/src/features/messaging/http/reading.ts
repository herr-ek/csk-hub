import { createRoute, z } from "@hono/zod-openapi"
import { type createRouter, errorResponses, instant, jsonResponse } from "@/core/http"
import { getConversationPage } from "../read-models/conversation/query"
import { searchMembers } from "../read-models/inbox/member-search"
import { listConversations } from "../read-models/inbox/query"
import { countUnreadConversations } from "../unread/service"
import { caller, conversationId, conversationParams } from "./context"
import { failures } from "./errors"

const InboxSchema = z
  .object({
    items: z.array(
      z.object({
        kind: z.enum(["direct", "group"]),
        id: z.string(),
        otherMemberName: z
          .string()
          .nullable()
          .openapi({ description: "The other member, or the Group Conversation's name; null after Erasure." }),
        preview: z.string().nullable(),
        sentAt: instant(),
        unreadCount: z.int(),
        canSend: z.boolean().openapi({ description: "False after departure or when the other member is inactive." })
      })
    )
  })
  .openapi("Inbox")

const ConversationPageSchema = z
  .object({
    kind: z.enum(["direct", "group"]),
    conversationId: z.string(),
    otherMemberName: z.string().nullable(),
    otherMemberProfileId: z.string().nullable().openapi({ description: "Direct only: the active member's id." }),
    canSend: z.boolean(),
    members: z.array(z.object({ id: z.string(), name: z.string() })),
    messages: z.array(
      z.object({
        id: z.string(),
        sequence: z.int(),
        text: z.string(),
        sentAt: instant(),
        authorUserId: z.string().nullable(),
        authorName: z.string().nullable(),
        isOwnMessage: z.boolean()
      })
    ),
    hasOlder: z.boolean(),
    nextBeforeSequence: z.int().nullable(),
    newestSequence: z.int(),
    readToken: z
      .string()
      .nullable()
      .openapi({ description: "Proves the caller saw `newestSequence`; required to mark it read." })
  })
  .openapi("ConversationPage")

export function registerReadingRoutes(router: ReturnType<typeof createRouter>) {
  router
    .openapi(
      createRoute({
        method: "get",
        path: "/conversations",
        operationId: "listConversations",
        summary: "The caller's Direct and Group Conversations, most recent first.",
        description: "A departed member keeps the history retained for them, read-only.",
        tags: ["messaging"],
        responses: { 200: jsonResponse("The inbox.", InboxSchema), 401: errorResponses[401] }
      }),
      async (c) => {
        const { context } = await caller(c)
        const items = await listConversations(context)
        return c.json({ items: items.map((item) => ({ ...item, sentAt: item.sentAt.toISOString() })) }, 200)
      }
    )
    .openapi(
      createRoute({
        method: "get",
        path: "/conversations/unread",
        operationId: "getConversationUnread",
        summary: "How many of the caller's Conversations hold an unread Message.",
        tags: ["messaging"],
        responses: {
          200: jsonResponse("The unread count.", z.object({ count: z.int() }).openapi("ConversationUnread")),
          401: errorResponses[401]
        }
      }),
      async (c) => {
        const { actor } = await caller(c)
        return c.json({ count: await countUnreadConversations(c.var.services.database, actor.userId) }, 200)
      }
    )
    .openapi(
      createRoute({
        method: "get",
        path: "/conversations/recipients",
        operationId: "searchMessageRecipients",
        summary: "Other active members to start a Conversation with, by name or username.",
        tags: ["messaging"],
        request: { query: z.object({ query: z.string().max(200).default("") }) },
        responses: {
          200: jsonResponse(
            "Up to 20 members.",
            z
              .object({
                items: z.array(z.object({ id: z.string(), name: z.string(), username: z.string().nullable() }))
              })
              .openapi("MessageRecipients")
          ),
          400: errorResponses[400],
          401: errorResponses[401]
        }
      }),
      async (c) => {
        const { context } = await caller(c)
        return c.json({ items: await searchMembers(c.req.valid("query").query, context) }, 200)
      }
    )
    .openapi(
      createRoute({
        method: "get",
        path: "/conversations/{conversationId}",
        operationId: "getConversation",
        summary: "A window of up to 50 Messages, oldest first, ending before `before` when given.",
        tags: ["messaging"],
        request: {
          params: conversationParams,
          query: z.object({ before: z.coerce.number().int().min(1).optional().openapi({ type: "integer" }) })
        },
        responses: {
          200: jsonResponse("The Conversation page.", ConversationPageSchema),
          400: errorResponses[400],
          401: errorResponses[401],
          ...failures(403, 404)
        }
      }),
      async (c) => {
        const { context } = await caller(c)
        const page = await getConversationPage(conversationId(c), c.req.valid("query").before, context)
        return c.json(
          {
            ...page,
            otherMemberProfileId: page.kind === "direct" ? page.otherMemberProfileId : null,
            messages: page.messages.map((item) => ({
              ...item,
              authorUserId: item.authorUserId ?? null,
              authorName: item.authorName ?? null,
              sentAt: item.sentAt.toISOString()
            })),
            nextBeforeSequence: page.nextBeforeSequence ?? null,
            readToken: page.readToken ?? null
          },
          200
        )
      }
    )
}
