import { createFileRoute } from "@tanstack/react-router"
import { load } from "@/app/pages"
import { AdminScreen, AdminScreenSkeleton } from "@/app/screens/AdminScreen"
import { adminOverviewQuery } from "@/features/org-structure/queries"

export const Route = createFileRoute("/_app/admin/")({
  loader: ({ context, location }) => load(context, location, adminOverviewQuery),
  pendingComponent: AdminScreenSkeleton,
  component: AdminScreen
})
