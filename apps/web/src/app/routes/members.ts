import { createRoute, notFound } from "@tanstack/react-router"
import { createElement } from "react"
import { sessionQuery } from "@/core/auth/session"
import { directoryQuery, directorySearch, memberProfileQuery, profileEditorQuery } from "@/features/members/queries"
import type { SignedInRoute } from "../AppLayouts"
import { load, type RouterContext } from "../pages"
import { routeSearch, withLazyScreen } from "./lazy-screen"

const members = () => import("@/features/members")

/** The signed-in member's own ID; the router has already sent signed-out callers to sign-in. */
function ownId(context: RouterContext) {
  const id = context.queryClient.getQueryData(sessionQuery.queryKey)?.user.id
  if (!id) throw notFound()
  return id
}

export function memberRoutes(parent: SignedInRoute) {
  const memberProfileRoute = createRoute({
    path: "/members/$memberId",
    getParentRoute: () => parent,
    loader: ({ context, location, params }) => load(context, location, memberProfileQuery(params.memberId))
  })
  return [
    withLazyScreen(
      createRoute({
        path: "/members",
        getParentRoute: () => parent,
        validateSearch: routeSearch,
        loaderDeps: ({ search }) => ({ search }),
        loader: ({ context, location, deps: { search } }) =>
          load(context, location, directoryQuery(directorySearch(search)))
      }),
      () => members().then((m) => ({ component: m.MemberDirectoryScreen, pendingComponent: m.MemberDirectorySkeleton }))
    ),
    withLazyScreen(memberProfileRoute, async () => {
      const { MemberProfilePage, MemberProfileSkeleton } = await members()
      return {
        component: function MemberProfilePageRoute() {
          const { memberId } = memberProfileRoute.useParams()
          return createElement(MemberProfilePage, { memberId })
        },
        pendingComponent: MemberProfileSkeleton
      }
    }),
    withLazyScreen(
      createRoute({
        path: "/me",
        getParentRoute: () => parent,
        loader: ({ context, location }) => load(context, location, memberProfileQuery(ownId(context)))
      }),
      () => members().then((m) => ({ component: m.OwnProfilePage, pendingComponent: m.MemberProfileSkeleton }))
    ),
    withLazyScreen(
      createRoute({
        path: "/me/edit",
        getParentRoute: () => parent,
        loader: ({ context, location }) => load(context, location, profileEditorQuery(ownId(context)))
      }),
      () => members().then((m) => ({ component: m.EditOwnProfilePage, pendingComponent: m.EditProfileSkeleton }))
    )
  ] as const
}
