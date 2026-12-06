import { createFileRoute } from "@tanstack/react-router"
import { load } from "@/app/pages"
import { upcomingEventsQuery } from "@/features/events/queries"
import { HomeScreen, HomeScreenSkeleton } from "@/features/home"
import { latestPostsQueryFromCache } from "@/features/posts/queries"

export const Route = createFileRoute("/_app/")({
  loader: ({ context, location }) =>
    load(context, location, upcomingEventsQuery, latestPostsQueryFromCache(context.queryClient)),
  pendingComponent: HomeScreenSkeleton,
  component: HomeScreen
})
