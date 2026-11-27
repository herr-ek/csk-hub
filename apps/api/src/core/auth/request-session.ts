import type { auth } from "./auth"

export type RequestSession = typeof auth.$Infer.Session

// Next.js read the session from its ambient request. Until the Hono API binds request headers
// here, nothing can read a session outside a test that replaces this module.
function unbound(): never {
  throw new Error("No request is bound to read a session from.")
}

export async function getRequestSession(): Promise<RequestSession | null> {
  return unbound()
}

/**
 * Validates the request against the stored session, bypassing Better Auth's cookie cache.
 * Callers must also check current User status: Better Auth does not reject an existing session
 * solely because its User is banned.
 */
export async function getFreshRequestSession(): Promise<RequestSession | null> {
  return unbound()
}
