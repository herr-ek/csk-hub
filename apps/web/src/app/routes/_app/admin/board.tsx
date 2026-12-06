import { createFileRoute } from "@tanstack/react-router"
import { load, routeSearch } from "@/app/pages"
import { BoardScreen, BoardScreenSkeleton } from "@/features/org-structure"
import { boardRosterQuery, yearSearch } from "@/features/org-structure/queries"

export const Route = createFileRoute("/_app/admin/board")({
  validateSearch: routeSearch,
  loaderDeps: ({ search }) => ({ search }),
  loader: ({ context, location, deps: { search } }) => load(context, location, boardRosterQuery(yearSearch(search))),
  pendingComponent: BoardScreenSkeleton,
  component: BoardScreen
})
