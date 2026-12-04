import { createFileRoute } from "@tanstack/react-router"
import { load, parseUuid } from "@/app/pages"
import { pageTitle } from "@/core/navigation/page-title"
import { EventPageScreen, EventPageScreenSkeleton } from "@/features/events"
import { eventPageQuery } from "@/features/events/queries"

export const Route = createFileRoute("/_app/events/$eventId")({
  params: { parse: ({ eventId }) => ({ eventId: parseUuid(eventId) }) },
  loader: async ({ context, location, params }) => {
    const query = eventPageQuery(params.eventId)
    await load(context, location, query)
    const page = context.queryClient.getQueryData(query.queryKey)
    return { title: page?.title }
  },
  head: ({ match, loaderData }) => pageTitle(match, loaderData?.title),
  pendingComponent: EventPageScreenSkeleton,
  component: EventRoute
})

function EventRoute() {
  const { eventId } = Route.useParams()
  return <EventPageScreen eventId={eventId} />
}
