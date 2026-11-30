import { verifyOAuthQueryParams } from "@better-auth/oauth-provider"
import { isAPIError } from "better-auth/api"
import type { Auth } from "@/core/auth"

/** What an OIDC consent screen shows about a signed authorization request. */
export type ConsentRequest = Readonly<{ clientName: string; redirectHost: string; scopes: string[] }>

/**
 * The client and scopes of a signed OAuth authorization query, as the provider redirected to the
 * consent page with it. Null when the signature does not verify or the client is unknown.
 */
export async function readConsentRequest(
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
