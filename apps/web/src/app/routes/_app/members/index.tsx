import { createFileRoute } from "@tanstack/react-router"
import { load } from "@/app/pages"
import { pageTitle } from "@/core/navigation/page-title"
import { MemberDirectoryScreen, MemberDirectorySkeleton } from "@/features/members"
import { directoryQuery, directoryRequest, directorySearch } from "@/features/members/queries"

export const Route = createFileRoute("/_app/members/")({
  validateSearch: directorySearch,
  loaderDeps: ({ search }) => ({ request: directoryRequest(search) }),
  loader: ({ context, location, deps: { request } }) => load(context, location, directoryQuery(request)),
  head: ({ match }) => pageTitle(match, match.context.t("MemberProfiles.directoryTitle")),
  pendingComponent: MemberDirectorySkeleton,
  component: MemberDirectoryRoute
})

function MemberDirectoryRoute() {
  return <MemberDirectoryScreen search={directoryRequest(Route.useSearch())} />
}
