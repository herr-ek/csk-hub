import { createFileRoute } from "@tanstack/react-router"
import { load } from "@/app/pages"
import { RehearsalScheduleScreen, RehearsalScheduleScreenSkeleton } from "@/features/events"
import { rehearsalScheduleQuery, scheduleFilters, scheduleSearch } from "@/features/events/queries"

export const Route = createFileRoute("/_app/events/manage/rehearsals")({
  validateSearch: scheduleSearch,
  loaderDeps: ({ search }) => ({ filters: scheduleFilters(search) }),
  loader: ({ context, location, deps: { filters } }) => load(context, location, rehearsalScheduleQuery(filters)),
  pendingComponent: RehearsalScheduleScreenSkeleton,
  component: RehearsalScheduleRoute
})

function RehearsalScheduleRoute() {
  return <RehearsalScheduleScreen filters={scheduleFilters(Route.useSearch())} />
}
