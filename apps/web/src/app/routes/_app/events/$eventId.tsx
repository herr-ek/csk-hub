import { createFileRoute } from "@tanstack/react-router"
import { load, parseUuid } from "@/app/pages"
import { EventPageScreen, EventPageScreenSkeleton } from "@/features/events"
import { eventPageQuery } from "@/features/events/queries"

export const Route = createFileRoute("/_app/events/$eventId")({
  params: { parse: ({ eventId }) => ({ eventId: parseUuid(eventId) }) },
  loader: ({ context, location, params }) => load(context, location, eventPageQuery(params.eventId)),
  pendingComponent: EventPageScreenSkeleton,
  component: EventRoute
})

function EventRoute() {
  const { eventId } = Route.useParams()
  return <EventPageScreen eventId={eventId} />
}
