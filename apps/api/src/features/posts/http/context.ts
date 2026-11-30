import type { Context } from "hono"
import { authorizationForValidatedUser } from "@/core/authz/authorization"
import type { ApiEnv } from "@/core/http"
import type { PostAccess } from "../access"

/**
 * The request's validated actor, and Post access that reloads its status and roles inside each
 * transaction, as the services expect.
 */
export async function caller(c: Context<ApiEnv>) {
  const { authorization } = await c.var.resolveRequest()
  const actor = authorization.requirePermission({ action: "app.access" })
  const withAccess: PostAccess = authorizationForValidatedUser(c.var.services.database, actor.userId).withCurrentRequest
  return { authorization, actor, access: { database: c.var.services.database, withAccess } }
}
