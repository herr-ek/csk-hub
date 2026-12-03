import { createFileRoute } from "@tanstack/react-router"
import { load } from "@/app/pages"
import { AbsenceReasonsScreen, AbsenceReasonsScreenSkeleton } from "@/features/events"
import { absenceReasonsQuery } from "@/features/events/queries"

export const Route = createFileRoute("/_app/admin/events/absence-reasons")({
  loader: ({ context, location }) => load(context, location, absenceReasonsQuery),
  pendingComponent: AbsenceReasonsScreenSkeleton,
  component: AbsenceReasonsScreen
})
