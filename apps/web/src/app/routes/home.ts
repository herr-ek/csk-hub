import { createRoute } from "@tanstack/react-router"
import { upcomingEventsQuery } from "@/features/events/queries"
import { latestPostsQueryFromCache } from "@/features/posts/queries"
import type { SignedInRoute } from "../AppLayouts"
import { load } from "../pages"
import { withLazyScreen } from "./lazy-screen"

export function homeRoutes(parent: SignedInRoute) {
  return [
    withLazyScreen(
      createRoute({
        path: "/",
        getParentRoute: () => parent,
        loader: ({ context, location }) =>
          load(context, location, upcomingEventsQuery, latestPostsQueryFromCache(context.queryClient))
      }),
      () => import("@/features/home").then((m) => ({ component: m.HomeScreen, pendingComponent: m.HomeScreenSkeleton }))
    )
  ] as const
}
