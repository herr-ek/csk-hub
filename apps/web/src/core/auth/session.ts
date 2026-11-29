import { type QueryClient, queryOptions, useQuery } from "@tanstack/react-query"
import { authClient } from "./auth-client"

/** The browser's Better Auth session, as `/api/auth/get-session` returns it. */
export type BrowserSession = typeof authClient.$Infer.Session

/**
 * The session the web app loads at start and reuses across navigations. It only shapes routing and
 * presentation: every protected read and command establishes fresh authority on the server.
 * Sign-in, sign-out, a 401 response and an account-status event reload it (`reloadSession`).
 *
 * While the app is open it is also reloaded every hour, in the background too. API reads never
 * extend a session, so this read is what lets Better Auth push back the expiry of a session in use
 * once it is older than a day, and send the renewed cookie.
 *
 * It reads the stored session, not Better Auth's five-minute cookie cache, and counts a deactivated
 * User's surviving session as signed out: the API refuses that session, so treating it as signed
 * in would send the User between sign-in and the app.
 */
export const sessionQuery = queryOptions({
  queryKey: ["session"],
  queryFn: async (): Promise<BrowserSession | null> => {
    const { data, error } = await authClient.getSession({ query: { disableCookieCache: true } })
    if (error) throw new Error(`Loading the session failed with ${error.status}.`)
    return data && data.user.banned !== true ? data : null
  },
  staleTime: Number.POSITIVE_INFINITY,
  refetchInterval: 60 * 60 * 1000,
  refetchIntervalInBackground: true,
  gcTime: Number.POSITIVE_INFINITY
})

/** The current session, or null when signed out. Undefined only before the app has started. */
export function useSession(): BrowserSession | null | undefined {
  return useQuery(sessionQuery).data
}

/**
 * Reloads the session after sign-in, sign-out, a 401 or an account-status change, and drops every
 * other cached read: they belonged to the previous identity.
 */
export async function reloadSession(queryClient: QueryClient) {
  const session = await queryClient.fetchQuery({ ...sessionQuery, staleTime: 0 })
  queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== sessionQuery.queryKey[0] })
  return session
}
