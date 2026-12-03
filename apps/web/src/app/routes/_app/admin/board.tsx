import { createFileRoute } from "@tanstack/react-router"
import { load } from "@/app/pages"
import { BoardScreen, BoardScreenSkeleton } from "@/features/org-structure"
import { boardRosterQuery, yearSearch } from "@/features/org-structure/queries"

export const Route = createFileRoute("/_app/admin/board")({
  validateSearch: yearSearch,
  loaderDeps: ({ search }) => ({ year: search.year }),
  loader: ({ context, location, deps }) => load(context, location, boardRosterQuery(deps.year)),
  pendingComponent: BoardScreenSkeleton,
  component: BoardRoute
})

function BoardRoute() {
  const { year } = Route.useSearch()
  return <BoardScreen year={year} />
}
