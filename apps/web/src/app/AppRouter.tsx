import type { QueryClient } from "@tanstack/react-query"
import { createRouter, type RouterHistory } from "@tanstack/react-router"
import { reloadSession, sessionQuery, sessionScope } from "@/core/auth/session"
import { NotFoundScreen, PendingScreen, RouteError } from "./AppLayouts"
import { routeTree } from "./routeTree.gen"

/**
 * Query strings stay plain text instead of TanStack Router's JSON values, for two reasons. A signed
 * OAuth request (`sig`, `exp`, repeated `ba_param`) must reach the API exactly as signed, and
 * bookmarked addresses such as `?year=2025` keep their meaning. A repeated key becomes a list, so it
 * survives the round trip. Each route's `validateSearch` turns the text into typed values.
 */
export function parseSearch(search: string): Record<string, unknown> {
  const parsed: Record<string, string | string[]> = {}
  for (const [key, value] of new URLSearchParams(search)) {
    const previous = parsed[key]
    parsed[key] = previous === undefined ? value : [...(Array.isArray(previous) ? previous : [previous]), value]
  }
  return parsed
}

export function stringifySearch(search: Record<string, unknown>): string {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(search))
    for (const item of Array.isArray(value) ? value : [value])
      if (item !== undefined && item !== null) params.append(key, String(item))
  const query = params.toString()
  return query ? `?${query}` : ""
}

/**
 * The web app's router. A link's destination code and data load on intent (hover, focus or touch);
 * cached data decides freshness, so the router keeps no separate preload cache.
 */
export function createAppRouter(queryClient: QueryClient, notifySessionChange: () => void, history?: RouterHistory) {
  let recovery: Promise<void> | undefined
  const router = createRouter({
    routeTree,
    history,
    context: { queryClient, reauthenticate, sessionChanged },
    defaultPreload: "intent",
    defaultPreloadStaleTime: 0,
    defaultPendingMs: 150,
    defaultPendingComponent: PendingScreen,
    defaultErrorComponent: RouteError,
    defaultNotFoundComponent: NotFoundScreen,
    scrollRestoration: true,
    parseSearch,
    stringifySearch
  })

  function reauthenticate() {
    recovery ??= recover().finally(() => {
      recovery = undefined
    })
    return recovery
  }

  async function recover() {
    const previous = sessionScope(queryClient.getQueryData(sessionQuery.queryKey))
    const session = await reloadSession(queryClient)
    // A changed scope already rechecks routing when the session query succeeds.
    if (previous === sessionScope(session)) await router.invalidate()
  }

  async function sessionChanged() {
    notifySessionChange()
    await reloadSession(queryClient)
  }

  return router
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof createAppRouter>
  }
}
