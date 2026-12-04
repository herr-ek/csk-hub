import { createFileRoute } from "@tanstack/react-router"
import { load } from "@/app/pages"
import { CommitteesScreen, CommitteesScreenSkeleton } from "@/features/org-structure"
import { committeesRosterQuery, committeesSearch } from "@/features/org-structure/queries"

export const Route = createFileRoute("/_app/admin/committees")({
  validateSearch: committeesSearch,
  loaderDeps: ({ search }) => ({ year: search.year }),
  loader: ({ context, location, deps }) => load(context, location, committeesRosterQuery(deps.year)),
  pendingComponent: CommitteesScreenSkeleton,
  component: CommitteesRoute
})

function CommitteesRoute() {
  const { committee, year } = Route.useSearch()
  return <CommitteesScreen committee={committee} year={year} />
}
