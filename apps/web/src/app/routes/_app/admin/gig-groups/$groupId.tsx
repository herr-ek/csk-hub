import { createFileRoute } from "@tanstack/react-router"
import { load, parseUuid } from "@/app/pages"
import { GigGroupScreen, GigGroupScreenSkeleton } from "@/features/org-structure"
import { gigGroupQuery } from "@/features/org-structure/queries"

export const Route = createFileRoute("/_app/admin/gig-groups/$groupId")({
  params: { parse: ({ groupId }) => ({ groupId: parseUuid(groupId) }) },
  loader: ({ context, location, params }) => load(context, location, gigGroupQuery(params.groupId)),
  pendingComponent: GigGroupScreenSkeleton,
  component: GigGroupScreenRoute
})

function GigGroupScreenRoute() {
  const { groupId } = Route.useParams()
  return <GigGroupScreen groupId={groupId} />
}
