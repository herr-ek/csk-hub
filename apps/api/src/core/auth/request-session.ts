import type { Auth } from "./create-auth"

export type RequestSession = Auth["$Infer"]["Session"]

/**
 * Validates the session named by these request headers against the stored session, bypassing
 * Better Auth's cookie cache and refresh. Read-only, so it is safe while a caller holds a Session
 * lock. Callers must still check User status: Better Auth does not reject an existing session
 * solely because its User is banned.
 */
export function readFreshSession(auth: Pick<Auth, "api">, headers: Headers): Promise<RequestSession | null> {
  return auth.api.getSession({ headers, query: { disableCookieCache: true, disableRefresh: true } })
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
