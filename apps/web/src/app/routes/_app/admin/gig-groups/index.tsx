import { createFileRoute } from "@tanstack/react-router"
import { load } from "@/app/pages"
import { GigGroupsScreen, GigGroupsScreenSkeleton } from "@/features/org-structure"
import { gigGroupsQuery } from "@/features/org-structure/queries"

export const Route = createFileRoute("/_app/admin/gig-groups/")({
  loader: ({ context, location }) => load(context, location, gigGroupsQuery),
  pendingComponent: GigGroupsScreenSkeleton,
  component: GigGroupsScreen
})
