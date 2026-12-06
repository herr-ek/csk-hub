import { createFileRoute } from "@tanstack/react-router"
import { load } from "@/app/pages"
import { EventsScreen, EventsScreenSkeleton } from "@/features/events"
import { eventListFilters, eventListSearch, managedEventsQuery } from "@/features/events/queries"

export const Route = createFileRoute("/_app/admin/events/")({
  validateSearch: eventListSearch,
  loaderDeps: ({ search }) => ({ filters: eventListFilters(search) }),
  loader: ({ context, location, deps: { filters } }) => load(context, location, managedEventsQuery(filters)),
  pendingComponent: EventsScreenSkeleton,
  component: EventsRoute
})

function EventsRoute() {
  return <EventsScreen filters={eventListFilters(Route.useSearch())} />
}
