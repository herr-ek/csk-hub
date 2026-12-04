import { createFileRoute } from "@tanstack/react-router"
import { load } from "@/app/pages"
import { pageTitle } from "@/core/navigation/page-title"
import { EventsScreen, EventsScreenSkeleton } from "@/features/events"
import { eventListFilters, eventListSearch, managedEventsQuery } from "@/features/events/queries"

export const Route = createFileRoute("/_app/admin/events/")({
  // The list is shared with Manage Events, and so is its breadcrumb.
  staticData: { crumbParents: [{ label: "events", to: "/events" }], crumb: "eventsManage" },
  validateSearch: eventListSearch,
  loaderDeps: ({ search }) => ({ filters: eventListFilters(search) }),
  loader: ({ context, location, deps: { filters } }) => load(context, location, managedEventsQuery(filters)),
  head: ({ match }) => pageTitle(match, match.context.t("Events.list.title")),
  pendingComponent: EventsScreenSkeleton,
  component: EventsRoute
})

function EventsRoute() {
  return <EventsScreen filters={eventListFilters(Route.useSearch())} />
}
