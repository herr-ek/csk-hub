import type { QueryClient } from "@tanstack/react-query"
import { sessionQuery } from "@/core/auth/session"

/**
 * Marks every cached read stale and refetches the ones on screen, when the activity stream could
 * not replay what this client missed; a write refreshes only the reads its feature owns. The
 * session is left alone: it reloads only on sign-in, sign-out, a 401 or an account-status event.
 */
export function refreshReads(queryClient: QueryClient) {
  return queryClient.invalidateQueries({ predicate: (query) => query.queryKey[0] !== sessionQuery.queryKey[0] })
}
