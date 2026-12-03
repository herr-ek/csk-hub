import { createFileRoute } from "@tanstack/react-router"
import { load, parseUuid, routeSearch } from "@/app/pages"
import { ConversationPage, ConversationScreenSkeleton } from "@/features/messaging"
import { beforeSequence, conversationQuery } from "@/features/messaging/queries"

export const Route = createFileRoute("/_app/messages/$conversationId")({
  params: { parse: ({ conversationId }) => ({ conversationId: parseUuid(conversationId) }) },
  validateSearch: routeSearch,
  loaderDeps: ({ search }) => ({ search }),
  loader: ({ context, location, params, deps: { search } }) =>
    load(context, location, conversationQuery(params.conversationId, beforeSequence(search))),
  pendingComponent: ConversationScreenSkeleton,
  component: ConversationRoute
})

function ConversationRoute() {
  const { conversationId } = Route.useParams()
  return <ConversationPage conversationId={conversationId} before={beforeSequence(Route.useSearch())} />
}
