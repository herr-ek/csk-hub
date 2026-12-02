import { MessagingAccessError } from "@csk-hub/shared/features/messaging/model/messaging-error"
import { z } from "@hono/zod-openapi"
import type { Context } from "hono"
import type { AuthorizationActor } from "@/core/authz"
import { authorizationForValidatedUser, type RequestAuthorization } from "@/core/authz/authorization"
import type { Database } from "@/core/db"
import type { MessagingContext } from "../model/context"

export const conversationParams = z.object({ conversationId: z.string() })
export const ConversationRefSchema = z.object({ conversationId: z.string() }).openapi("ConversationRef")

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Conversation ids are UUIDs; anything else names no Conversation. */
export function conversationId(c: Context) {
  const id = c.req.param("conversationId") ?? ""
  if (!UUID.test(id)) throw new MessagingAccessError("conversation-not-found")
  return id
}

/**
 * Messaging context for the request's actor. Outside a transaction it uses the request's own
 * authorization; inside one it reloads the actor's status and roles on that connection.
 */
export function messagingContext(
  database: Database,
  actor: AuthorizationActor,
  authorization: RequestAuthorization
): MessagingContext {
  return {
    database,
    authorize: async (request, connection) => {
      if (!connection) return authorization.requirePermission(request)
      // A transaction rechecks the User's status and roles; the request has already validated the session.
      const rechecked = authorizationForValidatedUser(connection, actor.userId)
      return rechecked.requirePermission(request)
    }
  }
}
