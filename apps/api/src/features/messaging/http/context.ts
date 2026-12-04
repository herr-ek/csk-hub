import { z } from "@hono/zod-openapi"
import type { AuthorizationActor } from "@/core/authz"
import { authorizationForValidatedUser, type RequestAuthorization } from "@/core/authz/authorization"
import type { Database } from "@/core/db"
import type { MessagingContext } from "../model/context"

/** A malformed id names no Conversation: its routers answer it with `conversationNotFound`. */
export const conversationParams = z.object({ conversationId: z.uuid() })
export const ConversationRefSchema = z.object({ conversationId: z.string() }).openapi("ConversationRef")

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
