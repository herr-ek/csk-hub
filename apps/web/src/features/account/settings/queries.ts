import { queryOptions } from "@tanstack/react-query"
import { ApiRequestError } from "@/core/api-client/result"
import { authClient } from "@/core/auth/auth-client"

/**
 * Better Auth's own session, read past its cookie cache, for the profile, two-factor and session
 * details the settings show. Apart from the app's session, so a settings change can refresh it.
 */
export const accountSessionQuery = queryOptions({
  queryKey: ["account", "session"],
  queryFn: async () => {
    const { data, error } = await authClient.getSession({ query: { disableCookieCache: true } })
    if (error) throw new ApiRequestError(error.status, error)
    // Signed out since the page was opened: the router sends the caller to sign-in.
    if (!data) throw new ApiRequestError(401, null)
    return data
  }
})
