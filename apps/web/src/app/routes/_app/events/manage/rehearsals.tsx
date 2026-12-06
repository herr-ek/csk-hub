import { createFileRoute } from "@tanstack/react-router"
import { load, routeSearch } from "@/app/pages"
import { RehearsalScheduleScreen, RehearsalScheduleScreenSkeleton } from "@/features/events"
import { rehearsalScheduleQuery, scheduleFilters } from "@/features/events/queries"

export const Route = createFileRoute("/_app/events/manage/rehearsals")({
  validateSearch: routeSearch,
  loaderDeps: ({ search }) => ({ filters: scheduleFilters(search) }),
  loader: ({ context, location, deps: { filters } }) => load(context, location, rehearsalScheduleQuery(filters)),
  pendingComponent: RehearsalScheduleScreenSkeleton,
  component: RehearsalScheduleScreen
})
