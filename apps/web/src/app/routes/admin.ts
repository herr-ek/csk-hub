import { createRoute } from "@tanstack/react-router"
import { createElement } from "react"
import { broadcastRecipientsQuery } from "@/features/notification-broadcast/queries"
import { oidcClientsQuery } from "@/features/oidc-clients/queries"
import {
  adminOverviewQuery,
  boardRosterQuery,
  choirPositionsRosterQuery,
  choirsRosterQuery,
  committeesRosterQuery,
  gigGroupQuery,
  gigGroupsQuery,
  groupHistoryQuery,
  yearSearch
} from "@/features/org-structure/queries"
import { usersQuery } from "@/features/user-management/queries"
import type { SignedInRoute } from "../AppLayouts"
import { load, requireUuid } from "../pages"
import { routeSearch, withLazyScreen } from "./lazy-screen"

const organisation = () => import("@/features/org-structure")

/**
 * The Admin overview and its management pages. The shell refuses non-Admins before these
 * load; the API refuses them again.
 */
export function adminRoutes(parent: SignedInRoute) {
  const gigGroupRoute = createRoute({
    path: "/admin/gig-groups/$groupId",
    getParentRoute: () => parent,
    loader: ({ context, location, params }) => {
      const groupId = requireUuid(params.groupId)
      return load(context, location, gigGroupQuery(groupId))
    }
  })
  const groupHistoryRoute = createRoute({
    path: "/admin/group-history/$groupId",
    getParentRoute: () => parent,
    loader: ({ context, location, params }) => {
      const groupId = requireUuid(params.groupId)
      return load(context, location, groupHistoryQuery(groupId))
    }
  })
  return [
    withLazyScreen(
      createRoute({
        path: "/admin",
        getParentRoute: () => parent,
        loader: ({ context, location }) => load(context, location, adminOverviewQuery)
      }),
      () =>
        import("../screens/AdminScreen").then((m) => ({
          component: m.AdminScreen,
          pendingComponent: m.AdminScreenSkeleton
        }))
    ),
    withLazyScreen(
      createRoute({
        path: "/admin/users",
        getParentRoute: () => parent,
        loader: ({ context, location }) => load(context, location, usersQuery)
      }),
      () =>
        import("@/features/user-management").then((m) => ({
          component: m.UsersScreen,
          pendingComponent: m.UsersScreenSkeleton
        }))
    ),
    withLazyScreen(
      createRoute({
        path: "/admin/notifications",
        getParentRoute: () => parent,
        loader: ({ context, location }) => load(context, location, broadcastRecipientsQuery())
      }),
      () => import("@/features/notification-broadcast").then((m) => ({ component: m.NotificationManagementScreen }))
    ),
    withLazyScreen(
      createRoute({
        path: "/admin/oidc-clients",
        getParentRoute: () => parent,
        loader: ({ context, location }) => load(context, location, oidcClientsQuery)
      }),
      () =>
        import("@/features/oidc-clients").then((m) => ({
          component: m.OidcClientsScreen,
          pendingComponent: m.OidcClientsScreenSkeleton
        }))
    ),
    withLazyScreen(
      createRoute({
        path: "/admin/choirs",
        getParentRoute: () => parent,
        loader: ({ context, location }) => load(context, location, choirsRosterQuery)
      }),
      () => organisation().then((m) => ({ component: m.ChoirsScreen, pendingComponent: m.ChoirsScreenSkeleton }))
    ),
    withLazyScreen(
      createRoute({
        path: "/admin/board",
        getParentRoute: () => parent,
        validateSearch: routeSearch,
        loaderDeps: ({ search }) => ({ search }),
        loader: ({ context, location, deps: { search } }) =>
          load(context, location, boardRosterQuery(yearSearch(search)))
      }),
      () => organisation().then((m) => ({ component: m.BoardScreen, pendingComponent: m.BoardScreenSkeleton }))
    ),
    withLazyScreen(
      createRoute({
        path: "/admin/choir-positions",
        getParentRoute: () => parent,
        loader: ({ context, location }) => load(context, location, choirPositionsRosterQuery)
      }),
      () =>
        organisation().then((m) => ({
          component: m.ChoirPositionsScreen,
          pendingComponent: m.ChoirPositionsScreenSkeleton
        }))
    ),
    withLazyScreen(
      createRoute({
        path: "/admin/committees",
        getParentRoute: () => parent,
        validateSearch: routeSearch,
        loaderDeps: ({ search }) => ({ search }),
        loader: ({ context, location, deps: { search } }) =>
          load(context, location, committeesRosterQuery(yearSearch(search)))
      }),
      () =>
        organisation().then((m) => ({ component: m.CommitteesScreen, pendingComponent: m.CommitteesScreenSkeleton }))
    ),
    withLazyScreen(
      createRoute({
        path: "/admin/gig-groups",
        getParentRoute: () => parent,
        loader: ({ context, location }) => load(context, location, gigGroupsQuery)
      }),
      () => organisation().then((m) => ({ component: m.GigGroupsScreen, pendingComponent: m.GigGroupsScreenSkeleton }))
    ),
    withLazyScreen(gigGroupRoute, async () => {
      const { GigGroupScreen, GigGroupScreenSkeleton } = await organisation()
      return {
        component: function GigGroupScreenRoute() {
          const { groupId } = gigGroupRoute.useParams()
          return createElement(GigGroupScreen, { groupId })
        },
        pendingComponent: GigGroupScreenSkeleton
      }
    }),
    withLazyScreen(groupHistoryRoute, async () => {
      const { GroupHistoryScreen, GroupHistoryScreenSkeleton } = await organisation()
      return {
        component: function GroupHistoryScreenRoute() {
          const { groupId } = groupHistoryRoute.useParams()
          return createElement(GroupHistoryScreen, { groupId })
        },
        pendingComponent: GroupHistoryScreenSkeleton
      }
    })
  ] as const
}
