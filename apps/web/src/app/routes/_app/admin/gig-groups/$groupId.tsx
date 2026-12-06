import { createFileRoute } from "@tanstack/react-router"
import { load, parseUuid } from "@/app/pages"
import { pageTitle } from "@/core/navigation/page-title"
import { GigGroupScreen, GigGroupScreenSkeleton } from "@/features/org-structure"
import { gigGroupQuery } from "@/features/org-structure/queries"

export const Route = createFileRoute("/_app/admin/gig-groups/$groupId")({
  params: { parse: ({ groupId }) => ({ groupId: parseUuid(groupId) }) },
  loader: async ({ context, location, params }) => {
    const query = gigGroupQuery(params.groupId)
    await load(context, location, query)
    const data = context.queryClient.getQueryData(query.queryKey)
    return { title: data?.gigGroup.name }
  },
  head: ({ match, loaderData }) => pageTitle(match, loaderData?.title),
  pendingComponent: GigGroupScreenSkeleton,
  component: GigGroupScreenRoute
})

function GigGroupScreenRoute() {
  const { groupId } = Route.useParams()
  return <GigGroupScreen groupId={groupId} />
}
