import { createFileRoute } from "@tanstack/react-router"
import { load } from "@/app/pages"
import { UpcomingEventsScreen, UpcomingEventsScreenSkeleton } from "@/features/events"
import { upcomingEventsQuery } from "@/features/events/queries"

export const Route = createFileRoute("/_app/events/")({
  loader: ({ context, location }) => load(context, location, upcomingEventsQuery),
  pendingComponent: UpcomingEventsScreenSkeleton,
  component: UpcomingEventsScreen
})
