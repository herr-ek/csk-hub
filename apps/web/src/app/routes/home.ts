import { upcomingEventsQuery } from "@/features/events/queries"
import { latestPostsQuery } from "@/features/posts/queries"
import { load, type Page } from "../pages"

export const homePages: Page[] = [
  {
    path: "/",
    screen: () => import("@/features/home").then((m) => ({ component: m.HomeScreen, pending: m.HomeScreenSkeleton })),
    loader: ({ context, location }) => load(context, location, upcomingEventsQuery, latestPostsQuery)
  }
]
