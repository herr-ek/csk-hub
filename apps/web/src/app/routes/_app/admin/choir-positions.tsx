import { createFileRoute } from "@tanstack/react-router"
import { load } from "@/app/pages"
import { pageTitle } from "@/core/navigation/page-title"
import { ChoirPositionsScreen, ChoirPositionsScreenSkeleton } from "@/features/org-structure"
import { choirPositionsRosterQuery } from "@/features/org-structure/queries"

export const Route = createFileRoute("/_app/admin/choir-positions")({
  staticData: { crumb: "adminChoirPositions" },
  loader: ({ context, location }) => load(context, location, choirPositionsRosterQuery),
  head: ({ match }) => pageTitle(match, match.context.t("OrgAdmin.choirPositions.title")),
  pendingComponent: ChoirPositionsScreenSkeleton,
  component: ChoirPositionsScreen
})
