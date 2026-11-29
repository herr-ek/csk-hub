import { queryOptions } from "@tanstack/react-query"
import { browserApiClient } from "@/core/api-client/browser"
import { describeConsentRequest, listOidcClients } from "@/core/api-client/generated"
import { ApiRequestError, read } from "@/core/api-client/result"

/**
 * The client and scopes a signed authorization request names, or null when it does not verify.
 * Each request is answered once, so nothing is kept after the screen closes.
 */
export function consentRequestQuery(query: string) {
  return queryOptions({
    queryKey: ["oauth-consent", query],
    queryFn: async () => {
      const { data, error, response } = await describeConsentRequest({ client: browserApiClient, body: { query } })
      if (response?.ok && data) return data
      if (response?.status === 400) return null
      throw new ApiRequestError(response?.status ?? 0, error)
    },
    gcTime: 0
  })
}

export const oidcClientsQuery = queryOptions({
  queryKey: ["oidc-clients"],
  queryFn: () => read(listOidcClients({ client: browserApiClient }))
})
