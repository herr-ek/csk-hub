import { createFileRoute } from "@tanstack/react-router"
import { load, routeSearch } from "@/app/pages"
import { EventsScreen, EventsScreenSkeleton } from "@/features/events"
import { eventListFilters, managedEventsQuery } from "@/features/events/queries"

export const Route = createFileRoute("/_app/admin/events/")({
  validateSearch: routeSearch,
  loaderDeps: ({ search }) => ({ filters: eventListFilters(search) }),
  loader: ({ context, location, deps: { filters } }) => load(context, location, managedEventsQuery(filters)),
  pendingComponent: EventsScreenSkeleton,
  component: EventsScreen
})
