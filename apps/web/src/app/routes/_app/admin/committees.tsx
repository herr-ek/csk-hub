import { createFileRoute } from "@tanstack/react-router"
import { load } from "@/app/pages"
import { pageTitle } from "@/core/navigation/page-title"
import { CommitteesScreen, CommitteesScreenSkeleton } from "@/features/org-structure"
import { committeesRosterQuery, committeesSearch } from "@/features/org-structure/queries"

export const Route = createFileRoute("/_app/admin/committees")({
  staticData: { crumb: "adminCommittees" },
  validateSearch: committeesSearch,
  loaderDeps: ({ search }) => ({ year: search.year }),
  loader: ({ context, location, deps }) => load(context, location, committeesRosterQuery(deps.year)),
  head: ({ match }) => pageTitle(match, match.context.t("OrgAdmin.committees.title")),
  pendingComponent: CommitteesScreenSkeleton,
  component: CommitteesRoute
})

function CommitteesRoute() {
  const { committee, year } = Route.useSearch()
  return <CommitteesScreen committee={committee} year={year} />
}
