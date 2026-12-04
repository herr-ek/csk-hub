import { formatGroupLabel, type GroupLabelInput } from "@csk-hub/shared/core/org-structure"
import { createFileRoute } from "@tanstack/react-router"
import { load, parseUuid } from "@/app/pages"
import type { Crumb } from "@/core/navigation/breadcrumbs"
import { pageTitle } from "@/core/navigation/page-title"
import { GroupHistoryScreen, GroupHistoryScreenSkeleton } from "@/features/org-structure"
import { groupHistoryQuery, managingPage } from "@/features/org-structure/queries"

export const Route = createFileRoute("/_app/admin/group-history/$groupId")({
  params: { parse: ({ groupId }) => ({ groupId: parseUuid(groupId) }) },
  loader: async ({ context, location, params }) => {
    const query = groupHistoryQuery(params.groupId)
    await load(context, location, query)
    const group = context.queryClient.getQueryData(query.queryKey)?.group
    if (!group) return { title: undefined }
    const name = formatGroupLabel(group.label as GroupLabelInput, (key, values) => context.t(`Groups.${key}`, values))
    // The breadcrumb leads back to the page that manages the Group, which its type decides.
    return {
      title: context.t("OrgAdmin.history.titleFor", { name }),
      crumbParents: [{ label: "admin", to: "/admin" }, managingPage(group.type)] satisfies Crumb[]
    }
  },
  head: ({ match, loaderData }) => pageTitle(match, loaderData?.title),
  pendingComponent: GroupHistoryScreenSkeleton,
  component: GroupHistoryScreenRoute
})

function GroupHistoryScreenRoute() {
  const { groupId } = Route.useParams()
  return <GroupHistoryScreen groupId={groupId} />
}
