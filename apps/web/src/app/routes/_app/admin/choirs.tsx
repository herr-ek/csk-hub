import { createFileRoute } from "@tanstack/react-router"
import { load } from "@/app/pages"
import { pageTitle } from "@/core/navigation/page-title"
import { ChoirsScreen, ChoirsScreenSkeleton } from "@/features/org-structure"
import { choirsRosterQuery } from "@/features/org-structure/queries"

export const Route = createFileRoute("/_app/admin/choirs")({
  staticData: { crumb: "adminChoirs" },
  loader: ({ context, location }) => load(context, location, choirsRosterQuery),
  head: ({ match }) => pageTitle(match, match.context.t("OrgAdmin.choirs.title")),
  pendingComponent: ChoirsScreenSkeleton,
  component: ChoirsScreen
})
