import { createFileRoute } from "@tanstack/react-router"
import { load, routeSearch } from "@/app/pages"
import { CommitteesScreen, CommitteesScreenSkeleton } from "@/features/org-structure"
import { committeesRosterQuery, yearSearch } from "@/features/org-structure/queries"

export const Route = createFileRoute("/_app/admin/committees")({
  validateSearch: routeSearch,
  loaderDeps: ({ search }) => ({ search }),
  loader: ({ context, location, deps: { search } }) =>
    load(context, location, committeesRosterQuery(yearSearch(search))),
  pendingComponent: CommitteesScreenSkeleton,
  component: CommitteesScreen
})
