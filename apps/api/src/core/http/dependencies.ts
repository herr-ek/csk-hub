import { oauthProviderAuthServerMetadata, verifyOAuthQueryParams } from "@better-auth/oauth-provider"
import { isAPIError } from "better-auth/api"
import type { Auth } from "@/core/auth/create-auth"
import { readFreshSession } from "@/core/auth/request-session"
import { createAuthorization } from "@/core/authz/authorization"
import type { Database } from "@/core/db"
import type { ApiDependencies, ConsentRequest } from "./request-context"

/**
 * Binds the API to a Better Auth instance and database. Each resolution reads the request's
 * session afresh and reloads the User, so revocation, expiry, deactivation and role changes apply
 * to the very next protected operation.
 */
export function createApiDependencies({
  auth,
  database,
  secret,
  publicOrigin,
  scheduleDelivery = () => {},
  shutdown
}: {
  auth: Auth
  database: Database
  secret: string
  publicOrigin?: string
  /** By default nothing is woken: queued records wait for a worker's next poll. */
  scheduleDelivery?: () => void
  shutdown?: AbortSignal
}): ApiDependencies {
  return {
    auth: {
      handler: (request) => auth.handler(request),
      authorizationServerMetadata: oauthProviderAuthServerMetadata(auth),
      async setPassword(headers, newPassword) {
        await auth.api.setPassword({ headers, body: { newPassword } })
      },
      describeConsentRequest: (oauthQuery, headers) => describeConsentRequest(auth, oauthQuery, headers)
    },
    authApi: auth.api,
    database,
    secret,
    publicOrigin,
    scheduleDelivery,
    shutdown,
    async resolveRequest(headers, responseHeaders) {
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
}

async function describeConsentRequest(
  auth: Auth,
  oauthQuery: string,
  headers: Headers
): Promise<ConsentRequest | null> {
  const params = new URLSearchParams(oauthQuery)
  // Only the signed parameters count; anything appended to the address is ignored.
  const signed = new Set(["sig", "ba_param", ...params.getAll("ba_param")])
  const query = new URLSearchParams([...params].filter(([key]) => signed.has(key)))
  if (!(await verifyOAuthQueryParams(query.toString(), (await auth.$context).secret))) return null

  const redirectUrl = URL.parse(query.get("redirect_uri") ?? "")
  const clientId = query.get("client_id")
  if (!redirectUrl || !clientId) return null

  const client = await auth.api.getOAuthClientPublic({ headers, query: { client_id: clientId } }).catch((error) => {
    if (isAPIError(error) && error.statusCode === 404) return null
    throw error
  })
  if (!client) return null
  return {
    clientName: client.client_name ?? client.client_id,
    redirectHost: redirectUrl.host,
    scopes: (query.get("scope") ?? "").split(" ").filter(Boolean)
  }
}
