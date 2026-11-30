import type { Context } from "hono"
import { createAuthorization } from "@/core/authz/authorization"
import type { ApiEnv } from "@/core/http"
import type { PostAccess } from "../access"

/**
 * The request's validated actor, and Post access that reloads its status and roles inside each
 * transaction, as the services expect.
 */
export async function caller(c: Context<ApiEnv>) {
  const { authorization } = await c.var.resolveRequest()
  const actor = authorization.requirePermission({ action: "app.access" })
  const withAccess: PostAccess = createAuthorization({
    database: c.var.services.database,
    readSession: async () => ({ user: { id: actor.userId } })
  }).withCurrentRequest
  return { authorization, actor, dependencies: { database: c.var.services.database, withAccess } }
}
