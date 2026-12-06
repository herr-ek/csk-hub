import { createFileRoute } from "@tanstack/react-router"
import { load } from "@/app/pages"
import { pageTitle } from "@/core/navigation/page-title"
import { UpcomingEventsScreen, UpcomingEventsScreenSkeleton } from "@/features/events"
import { upcomingEventsQuery, upcomingEventsSearch } from "@/features/events/queries"

export const Route = createFileRoute("/_app/events/")({
  validateSearch: upcomingEventsSearch,
  loader: ({ context, location }) => load(context, location, upcomingEventsQuery),
  head: ({ match }) => pageTitle(match, match.context.t("Navigation.routes.events")),
  pendingComponent: UpcomingEventsScreenSkeleton,
  component: UpcomingEventsRoute
})

function UpcomingEventsRoute() {
  // An unknown type in the address is ignored, as in the management list's filters.
  return <UpcomingEventsScreen type={Route.useSearch().type} />
}
