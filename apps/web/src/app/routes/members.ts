import { notFound } from "@tanstack/react-router"
import { sessionQuery } from "@/core/auth/session"
import { directoryQuery, directorySearch, memberProfileQuery, profileEditorQuery } from "@/features/members/queries"
import { load, type Page, type RouterContext } from "../pages"

const members = () => import("@/features/members")

/** The signed-in member's own ID; the router has already sent signed-out callers to sign-in. */
function ownId(context: RouterContext) {
  const id = context.queryClient.getQueryData(sessionQuery.queryKey)?.user.id
  if (!id) throw notFound()
  return id
}

export const memberPages: Page[] = [
  {
    path: "/members",
    screen: () => members().then((m) => ({ component: m.MemberDirectoryScreen, pending: m.MemberDirectorySkeleton })),
    loader: ({ context, location, search }) => load(context, location, directoryQuery(directorySearch(search)))
  },
  {
    path: "/members/$memberId",
    screen: () => members().then((m) => ({ component: m.MemberProfilePage, pending: m.MemberProfileSkeleton })),
    loader: ({ context, location, params }) => load(context, location, memberProfileQuery(params.memberId))
  },
  {
    path: "/me",
    screen: () => members().then((m) => ({ component: m.OwnProfilePage, pending: m.MemberProfileSkeleton })),
    loader: ({ context, location }) => load(context, location, memberProfileQuery(ownId(context)))
  },
  {
    path: "/me/edit",
    screen: () => members().then((m) => ({ component: m.EditOwnProfilePage, pending: m.EditProfileSkeleton })),
    loader: ({ context, location }) => load(context, location, profileEditorQuery(ownId(context)))
  }
]
