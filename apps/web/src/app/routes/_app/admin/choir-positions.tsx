import { createFileRoute } from "@tanstack/react-router"
import { load } from "@/app/pages"
import { ChoirPositionsScreen, ChoirPositionsScreenSkeleton } from "@/features/org-structure"
import { choirPositionsRosterQuery } from "@/features/org-structure/queries"

export const Route = createFileRoute("/_app/admin/choir-positions")({
  loader: ({ context, location }) => load(context, location, choirPositionsRosterQuery),
  pendingComponent: ChoirPositionsScreenSkeleton,
  component: ChoirPositionsScreen
})
