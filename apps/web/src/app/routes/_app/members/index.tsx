import { createFileRoute } from "@tanstack/react-router"
import { load, routeSearch } from "@/app/pages"
import { MemberDirectoryScreen, MemberDirectorySkeleton } from "@/features/members"
import { directoryQuery, directorySearch } from "@/features/members/queries"

export const Route = createFileRoute("/_app/members/")({
  validateSearch: routeSearch,
  loaderDeps: ({ search }) => ({ search }),
  loader: ({ context, location, deps: { search } }) => load(context, location, directoryQuery(directorySearch(search))),
  pendingComponent: MemberDirectorySkeleton,
  component: MemberDirectoryScreen
})
