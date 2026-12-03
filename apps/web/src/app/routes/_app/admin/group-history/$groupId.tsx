import { createFileRoute } from "@tanstack/react-router"
import { load, parseUuid } from "@/app/pages"
import { GroupHistoryScreen, GroupHistoryScreenSkeleton } from "@/features/org-structure"
import { groupHistoryQuery } from "@/features/org-structure/queries"

export const Route = createFileRoute("/_app/admin/group-history/$groupId")({
  params: { parse: ({ groupId }) => ({ groupId: parseUuid(groupId) }) },
  loader: ({ context, location, params }) => load(context, location, groupHistoryQuery(params.groupId)),
  pendingComponent: GroupHistoryScreenSkeleton,
  component: GroupHistoryScreenRoute
})

function GroupHistoryScreenRoute() {
  const { groupId } = Route.useParams()
  return <GroupHistoryScreen groupId={groupId} />
}
