import { createFileRoute } from "@tanstack/react-router"
import { load } from "@/app/pages"
import { NewEventScreen, NewEventScreenSkeleton } from "@/features/events"
import { eventFormOptionsQuery } from "@/features/events/queries"

export const Route = createFileRoute("/_app/events/manage/new")({
  loader: ({ context, location }) => load(context, location, eventFormOptionsQuery),
  pendingComponent: NewEventScreenSkeleton,
  component: NewEventScreen
})
