import type { AuthorizationActor } from "@/core/authz"
import { authorizationForValidatedUser } from "@/core/authz/authorization"
import type { Database } from "@/core/db"
import type { PostAccess } from "../access"

/** Post access for the request's actor, reloading their status and roles inside each transaction. */
export function postAccess(database: Database, actor: AuthorizationActor): PostAccess {
  return { database, withAccess: authorizationForValidatedUser(database, actor.userId).withCurrentRequest }
}
