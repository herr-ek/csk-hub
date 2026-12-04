import { createRootRouteWithContext, HeadContent, Outlet, redirect } from "@tanstack/react-router"
import { RouteError } from "@/app/ErrorScreens"
import type { RouterContext } from "@/app/pages"
import { canonicalPathname } from "@/core/auth/route-access"
import { sessionQuery } from "@/core/auth/session"
import { appTitle } from "@/core/navigation/page-title"

/**
 * Every page: a path with a locale prefix or a trailing slash goes to its canonical path, then the
 * session (loaded once, then cached) joins the context of every route below. The tab is titled
 * "CSK Hub" unless the page's own `head` names it (`pageTitle`).
 *
 * There is no not-found boundary here: a page that throws `notFound()` renders "Page not found" in
 * its own place, inside its layout. A path no page claims lands on the shell's `$` splat.
 */
export const Route = createRootRouteWithContext<RouterContext>()({
  beforeLoad: async ({ context, location }) => {
    const pathname = canonicalPathname(location.pathname)
    if (pathname !== location.pathname) {
      const suffix = location.href.match(/[?#].*$/)?.[0] ?? ""
      throw redirect({ href: pathname + suffix, replace: true })
    }
    return { session: await context.queryClient.ensureQueryData(sessionQuery) }
  },
  head: () => appTitle,
  component: Root,
  errorComponent: RouteError
})

function Root() {
  return (
    <>
      <HeadContent />
      <Outlet />
    </>
  )
}
