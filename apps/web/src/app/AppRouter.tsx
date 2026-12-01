import type { QueryClient } from "@tanstack/react-query"
import { createRoute, createRouter } from "@tanstack/react-router"
import { reloadSession, sessionQuery, sessionScope } from "@/core/auth/session"
import { appLayout, appPages, NotFoundScreen, PendingScreen, publicLayout, RouteError, rootRoute } from "./AppLayouts"
import { publicRoutes, signedInRoutes } from "./routes"

const unknownPath = createRoute({ getParentRoute: () => appPages, path: "$", component: NotFoundScreen })

const routeTree = rootRoute.addChildren([
  appLayout.addChildren([appPages.addChildren([...signedInRoutes(appPages), unknownPath])]),
  publicLayout.addChildren(publicRoutes(publicLayout))
])

/**
 * Query strings stay plain strings, as the pages and their bookmarks have always used them. A
 * repeated key, as in a signed OAuth request, becomes a list so that it survives the round trip.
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
export function createAppRouter(queryClient: QueryClient, notifySessionChange: () => void) {
  let recovery: Promise<void> | undefined
  const router = createRouter({
    routeTree,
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
