import { createFileRoute } from "@tanstack/react-router"
import { load } from "@/app/pages"
import { pageTitle } from "@/core/navigation/page-title"
import { GigGroupsScreen, GigGroupsScreenSkeleton } from "@/features/org-structure"
import { gigGroupsQuery } from "@/features/org-structure/queries"

export const Route = createFileRoute("/_app/admin/gig-groups/")({
  loader: ({ context, location }) => load(context, location, gigGroupsQuery),
  head: ({ match }) => pageTitle(match, match.context.t("OrgAdmin.gigGroups.title")),
  pendingComponent: GigGroupsScreenSkeleton,
  component: GigGroupsScreen
})
