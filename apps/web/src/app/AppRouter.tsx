import type { QueryClient } from "@tanstack/react-query"
import { useQueryErrorResetBoundary } from "@tanstack/react-query"
import {
  createLazyRoute,
  createRootRouteWithContext,
  createRoute,
  createRouter,
  type ErrorComponentProps,
  type NotFoundRouteProps,
  notFound,
  redirect,
  useRouter
} from "@tanstack/react-router"
import { isUnavailable } from "@/core/api-client/result"
import { canonicalPathname, getRouteAccessDecision } from "@/core/auth/route-access"
import { reloadSession, sessionQuery, sessionScope } from "@/core/auth/session"
import { AppLayout, FailedScreen, ForbiddenScreen, NotFoundScreen, PendingScreen, PublicLayout } from "./AppLayouts"
import type { Page, RouterContext } from "./pages"
import { publicPages, signedInPages } from "./routes"

/**
 * What a page the session's role does not open throws: a not-found carrying this, so the router
 * renders the forbidden screen in the page's place. A thrown `Error` would do the same, but the
 * router and React would report it in the console as a failure.
 */
const FORBIDDEN = { forbidden: true } as const

function MissingOrForbidden({ data }: NotFoundRouteProps) {
  return data === FORBIDDEN ? <ForbiddenScreen /> : <NotFoundScreen />
}

function RouteError({ error, reset }: ErrorComponentProps) {
  const router = useRouter()
  const queries = useQueryErrorResetBoundary()
  if (isUnavailable(error)) return <NotFoundScreen />
  return (
    <FailedScreen
      retry={() => {
        queries.reset()
        reset()
        void router.invalidate()
      }}
    />
  )
}

const rootRoute = createRootRouteWithContext<RouterContext>()({
  beforeLoad: async ({ context, location }) => {
    const pathname = canonicalPathname(location.pathname)
    if (pathname !== location.pathname) {
      throw redirect({ href: pathname + location.href.slice(location.pathname.length), replace: true })
    }
    const session = await context.queryClient.ensureQueryData(sessionQuery)
    const access = await getRouteAccessDecision(pathname, session, location.href)
    if (access.kind === "redirect") throw redirect({ href: access.location })
    return { access }
  },
  notFoundComponent: NotFoundScreen,
  errorComponent: RouteError
})

const appLayout = createRoute({ getParentRoute: () => rootRoute, id: "app", component: AppLayout })
const publicLayout = createRoute({ getParentRoute: () => rootRoute, id: "public", component: PublicLayout })

/**
 * The signed-in pages, below the shell so that a refused page still shows the navigation. Every
 * path no page claims lands here too and renders "Page not found".
 */
const appPages = createRoute({
  getParentRoute: () => appLayout,
  id: "pages",
  beforeLoad: ({ context }) => {
    if (context.access.kind === "forbidden") throw notFound({ data: FORBIDDEN })
  },
  // A refused role, and a page's loader answering 403 or 404 with notFound(), render here, inside the shell.
  notFoundComponent: MissingOrForbidden,
  errorComponent: RouteError
})

const unknownPath = createRoute({ getParentRoute: () => appPages, path: "$", component: NotFoundScreen })

function page(parent: typeof appPages | typeof publicLayout, { path, screen, loader }: Page) {
  return createRoute({
    getParentRoute: () => parent,
    path,
    loaderDeps: ({ search }) => ({ search: search as Record<string, string | string[] | undefined> }),
    loader: loader
      ? ({ context, location, params, deps }) =>
          loader({ context, location, params: params as Record<string, string>, search: deps.search })
      : undefined
  }).lazy(() =>
    screen().then(({ component, pending }) => createLazyRoute(path)({ component, pendingComponent: pending }))
  )
}

const routeTree = rootRoute.addChildren([
  appLayout.addChildren([
    appPages.addChildren([...signedInPages.map((definition) => page(appPages, definition)), unknownPath])
  ]),
  publicLayout.addChildren(publicPages.map((definition) => page(publicLayout, definition)))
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
export function createAppRouter(queryClient: QueryClient) {
  let recovery: Promise<void> | undefined
  const router = createRouter({
    routeTree,
    context: { queryClient, reauthenticate },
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

  return router
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof createAppRouter>
  }
}
