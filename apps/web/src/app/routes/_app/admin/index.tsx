import { createFileRoute } from "@tanstack/react-router"
import { load } from "@/app/pages"
import { AdminScreen, AdminScreenSkeleton } from "@/app/screens/AdminScreen"
import { pageTitle } from "@/core/navigation/page-title"
import { adminOverviewQuery } from "@/features/org-structure/queries"

export const Route = createFileRoute("/_app/admin/")({
  loader: ({ context, location }) => load(context, location, adminOverviewQuery),
  head: ({ match }) => pageTitle(match, match.context.t("Admin.title")),
  pendingComponent: AdminScreenSkeleton,
  component: AdminScreen
})
