import {
  createBrowserHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider
} from "@tanstack/react-router"
import type { ReactNode } from "react"

/**
 * Mounts `page` at `/` in a real router, with an empty page that `leave` navigates to. It
 * uses the browser's history, so blockers also see the tab being closed or reloaded. Call
 * `registerDom` first; the location starts over at `/` each time.
 */
export function pageRouter(page: () => ReactNode) {
  window.history.replaceState(null, "", "/")
  const root = createRootRoute({ component: Outlet })
  const routeTree = root.addChildren([
    createRoute({ getParentRoute: () => root, path: "/", component: page }),
    createRoute({ getParentRoute: () => root, path: "/elsewhere", component: () => null })
  ])
  const router = createRouter({ routeTree, history: createBrowserHistory() })
  return {
    router,
    element: <RouterProvider router={router} />,
    leave: () => router.navigate({ href: "/elsewhere" })
  }
}
