import { createFileRoute } from "@tanstack/react-router"
import { load } from "@/app/pages"
import { pageTitle } from "@/core/navigation/page-title"
import { BoardScreen, BoardScreenSkeleton } from "@/features/org-structure"
import { boardRosterQuery, yearSearch } from "@/features/org-structure/queries"

export const Route = createFileRoute("/_app/admin/board")({
  staticData: { crumb: "adminBoard" },
  validateSearch: yearSearch,
  loaderDeps: ({ search }) => ({ year: search.year }),
  loader: ({ context, location, deps }) => load(context, location, boardRosterQuery(deps.year)),
  head: ({ match }) => pageTitle(match, match.context.t("OrgAdmin.board.title")),
  pendingComponent: BoardScreenSkeleton,
  component: BoardRoute
})

function BoardRoute() {
  const { year } = Route.useSearch()
  return <BoardScreen year={year} />
}
