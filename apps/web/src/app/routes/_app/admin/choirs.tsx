import { createFileRoute } from "@tanstack/react-router"
import { load } from "@/app/pages"
import { ChoirsScreen, ChoirsScreenSkeleton } from "@/features/org-structure"
import { choirsRosterQuery } from "@/features/org-structure/queries"

export const Route = createFileRoute("/_app/admin/choirs")({
  loader: ({ context, location }) => load(context, location, choirsRosterQuery),
  pendingComponent: ChoirsScreenSkeleton,
  component: ChoirsScreen
})
