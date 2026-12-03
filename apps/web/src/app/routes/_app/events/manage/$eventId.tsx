import { createFileRoute } from "@tanstack/react-router"
import { load, parseUuid } from "@/app/pages"
import { EventScreen, EventScreenSkeleton } from "@/features/events"
import { eventEditorQuery } from "@/features/events/queries"

export const Route = createFileRoute("/_app/events/manage/$eventId")({
  params: { parse: ({ eventId }) => ({ eventId: parseUuid(eventId) }) },
  loader: ({ context, location, params }) => load(context, location, eventEditorQuery(params.eventId)),
  pendingComponent: EventScreenSkeleton,
  component: EventEditorRoute
})

function EventEditorRoute() {
  const { eventId } = Route.useParams()
  return <EventScreen eventId={eventId} />
}
