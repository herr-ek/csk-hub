import { createFileRoute } from "@tanstack/react-router"
import { load } from "@/app/pages"
import { LocationsScreen, LocationsScreenSkeleton } from "@/features/events"
import { locationsQuery } from "@/features/events/queries"

export const Route = createFileRoute("/_app/admin/events/locations")({
  loader: ({ context, location }) => load(context, location, locationsQuery),
  pendingComponent: LocationsScreenSkeleton,
  component: LocationsScreen
})
