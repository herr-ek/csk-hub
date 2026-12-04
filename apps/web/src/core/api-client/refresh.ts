import { type QueryClient, useQueryClient } from "@tanstack/react-query"
import { useCallback } from "react"
import { sessionQuery } from "@/core/auth/session"

/**
 * Marks every cached read stale and refetches the ones on screen, after a write or when the
 * activity stream could not replay what this client missed. The session is left alone: it reloads
 * only on sign-in, sign-out, a 401 or an account-status event.
 */
export function refreshReads(queryClient: QueryClient) {
  return queryClient.invalidateQueries({ predicate: (query) => query.queryKey[0] !== sessionQuery.queryKey[0] })
}

/** `refreshReads` for a screen: call the returned function after a write. */
export function useRefreshReads() {
  const queryClient = useQueryClient()
  return useCallback(() => refreshReads(queryClient), [queryClient])
}
