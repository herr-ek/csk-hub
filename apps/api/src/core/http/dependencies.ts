import { oauthProviderAuthServerMetadata } from "@better-auth/oauth-provider"
import type { Auth } from "@/core/auth/create-auth"
import { readFreshSession } from "@/core/auth/request-session"
import { createAuthorization } from "@/core/authz/authorization"
import type { Database } from "@/core/db"
import type { ApiDependencies } from "./request-context"

/**
 * Binds the API to a Better Auth instance and database. Each resolution reads the request's
 * session afresh and reloads the User, so revocation, expiry, deactivation and role changes apply
 * to the very next protected operation.
 */
export function createApiDependencies({
  auth,
  database,
  publicOrigin
}: {
  auth: Auth
  database: Database
  publicOrigin?: string
}): ApiDependencies {
  return {
    auth: {
      handler: (request) => auth.handler(request),
      authorizationServerMetadata: oauthProviderAuthServerMetadata(auth)
    },
    database,
    publicOrigin,
    async resolveRequest(headers) {
      let impersonatedBy: string | null = null
      let sessionId: string | null = null
      const authorization = await createAuthorization({
        database,
        readSession: async () => {
          const session = await readFreshSession(auth, headers)
          impersonatedBy = session?.session.impersonatedBy ?? null
          sessionId = session?.session.id ?? null
          return session
        }
      }).forCurrentRequest()
      if (!authorization.actor) return { authorization, impersonatedBy: null, sessionId: null }
      return { authorization, impersonatedBy, sessionId }
    }
  }
}
