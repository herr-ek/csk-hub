import type { Auth } from "@/core/auth/create-auth"
import { readFreshSession } from "@/core/auth/request-session"
import { createAuthorization } from "@/core/authz/authorization"
import type { Database } from "@/core/db"
import type { RequestResolver } from "./request-context"

/** Resolves a request's actor from its session cookie, revalidating the session and reloading the User. */
export function createRequestResolver(auth: Auth, database: Database): RequestResolver {
  return async (headers, responseHeaders) => {
    let impersonatedBy: string | null = null
    let sessionId: string | null = null
    let sessionUserId: string | null = null
    const authorization = await createAuthorization({
      database,
      readSession: async () => {
        const { session, setCookies } = await readFreshSession(auth, headers)
        for (const cookie of setCookies) responseHeaders.append("Set-Cookie", cookie)
        impersonatedBy = session?.session.impersonatedBy ?? null
        sessionId = session?.session.id ?? null
        sessionUserId = session?.user.id ?? null
        return session
      }
    }).forCurrentRequest()
    if (!authorization.actor) return { authorization, impersonatedBy: null, sessionId: null, sessionUserId }
    return { authorization, impersonatedBy, sessionId, sessionUserId }
  }
}
