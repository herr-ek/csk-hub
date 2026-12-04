import { createFileRoute } from "@tanstack/react-router"
import { load, parseUuid } from "@/app/pages"
import { ConversationPage, ConversationScreenSkeleton } from "@/features/messaging"
import { conversationQuery, conversationSearch } from "@/features/messaging/queries"

export const Route = createFileRoute("/_app/messages/$conversationId")({
  params: { parse: ({ conversationId }) => ({ conversationId: parseUuid(conversationId) }) },
  validateSearch: conversationSearch,
  loaderDeps: ({ search }) => ({ before: search.before }),
  loader: ({ context, location, params, deps }) =>
    load(context, location, conversationQuery(params.conversationId, deps.before)),
  pendingComponent: ConversationScreenSkeleton,
  component: ConversationRoute
})

function ConversationRoute() {
  const { conversationId } = Route.useParams()
  const { before } = Route.useSearch()
  return <ConversationPage conversationId={conversationId} before={before} />
}
