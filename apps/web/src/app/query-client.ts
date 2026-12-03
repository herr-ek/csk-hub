import { MutationCache, QueryCache, QueryClient } from "@tanstack/react-query"
import { ApiRequestError, isUnauthenticated, isUnavailable } from "@/core/api-client/result"

import { sessionQuery, sessionScope } from "@/core/auth/session"

export function createQueryClient(onUnauthenticated: () => void, onSessionChange = () => {}) {
  let scope: ReturnType<typeof sessionScope>
  const client = new QueryClient({
    queryCache: new QueryCache({
      onSuccess: (_, query) => {
        if (query.queryKey[0] !== sessionQuery.queryKey[0]) return
        const previous = scope
        scope = sessionScope(client.getQueryData(sessionQuery.queryKey))
        if (previous !== undefined && previous !== scope) {
          client.removeQueries({ predicate: (read) => read !== query })
          onSessionChange()
        }
      },
      onError: (error, query) => {
        // Suspense keeps serving cached data after a failed refresh unless the data is cleared.
        if (isUnavailable(error) || isUnauthenticated(error)) query.setState({ data: undefined })
        if (isUnauthenticated(error) && query.getObserversCount() > 0) onUnauthenticated()
      }
    }),
    mutationCache: new MutationCache({
      onError: (error) => {
        if (isUnauthenticated(error)) onUnauthenticated()
      }
    }),
    defaultOptions: {
      queries: {
        staleTime: 0,
        gcTime: 30 * 60_000,
        refetchOnWindowFocus: false,
        // A refused or missing resource will not change on retry; a network blip may.
        retry: (failures, error) =>
          failures < 2 && !(error instanceof ApiRequestError && error.status >= 400 && error.status < 500)
      }
    }
  })
  return client
}
