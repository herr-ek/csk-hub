import type { Auth } from "./create-auth"

export type RequestSession = Auth["$Infer"]["Session"]

/**
 * Validates the session named by these request headers against the stored session, bypassing
 * Better Auth's cookie cache and refresh. Read-only, so it is safe while a caller holds a Session
 * lock. Callers must still check User status: Better Auth does not reject an existing session
 * solely because its User is banned.
 *
 * Better Auth's `Set-Cookie` values come back with the session: for a revoked or expired session
 * they delete its cookies, and the caller's response must carry them.
 */
export async function readFreshSession(
  auth: Pick<Auth, "api">,
  headers: Headers
): Promise<{ session: RequestSession | null; setCookies: string[] }> {
  const { headers: responseHeaders, response } = await auth.api.getSession({
    headers,
    query: { disableCookieCache: true, disableRefresh: true },
    returnHeaders: true
  })
  return { session: response, setCookies: lastPerName(responseHeaders.getSetCookie()) }
}

/** Better Auth may set a cookie twice in one call; as a cookie jar would, the last value wins. */
function lastPerName(setCookies: string[]) {
  return [...new Map(setCookies.map((value) => [value.split("=")[0], value])).values()]
}

// Feature services not yet served over HTTP still read the session from an ambient request, as
// Next.js supplied it. HTTP routes pass the resolved request explicitly instead, so these stay
// unbound and only tests that replace this module can call them.
function unbound(): never {
  throw new Error("No request is bound to read a session from.")
}

export async function getRequestSession(): Promise<RequestSession | null> {
  return unbound()
}

export async function getFreshRequestSession(): Promise<RequestSession | null> {
  return unbound()
}
