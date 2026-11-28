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
import { load, type Page, requireUuid } from "../pages"

const organisation = () => import("@/features/org-structure")

/**
 * The Admin overview and the organisation's Admin pages. The shell refuses non-Admins before these
 * load; the API refuses them again.
 */
export const adminPages: Page[] = [
  {
    path: "/admin",
    screen: () =>
      import("../screens/admin").then((m) => ({ component: m.AdminScreen, pending: m.AdminScreenSkeleton })),
    loader: ({ context, location }) => load(context, location, adminOverviewQuery)
  },
  {
    path: "/admin/choirs",
    screen: () => organisation().then((m) => ({ component: m.ChoirsScreen, pending: m.ChoirsScreenSkeleton })),
    loader: ({ context, location }) => load(context, location, choirsRosterQuery)
  },
  {
    path: "/admin/board",
    screen: () => organisation().then((m) => ({ component: m.BoardScreen, pending: m.BoardScreenSkeleton })),
    loader: ({ context, location, search }) => load(context, location, boardRosterQuery(yearSearch(search)))
  },
  {
    path: "/admin/choir-positions",
    screen: () =>
      organisation().then((m) => ({ component: m.ChoirPositionsScreen, pending: m.ChoirPositionsScreenSkeleton })),
    loader: ({ context, location }) => load(context, location, choirPositionsRosterQuery)
  },
  {
    path: "/admin/committees",
    screen: () => organisation().then((m) => ({ component: m.CommitteesScreen, pending: m.CommitteesScreenSkeleton })),
    loader: ({ context, location, search }) => load(context, location, committeesRosterQuery(yearSearch(search)))
  },
  {
    path: "/admin/gig-groups",
    screen: () => organisation().then((m) => ({ component: m.GigGroupsScreen, pending: m.GigGroupsScreenSkeleton })),
    loader: ({ context, location }) => load(context, location, gigGroupsQuery)
  },
  {
    path: "/admin/gig-groups/$groupId",
    screen: () => organisation().then((m) => ({ component: m.GigGroupScreen, pending: m.GigGroupScreenSkeleton })),
    loader: ({ context, location, params }) => {
      requireUuid(params.groupId)
      return load(context, location, gigGroupQuery(params.groupId as string))
    }
  },
  {
    path: "/admin/group-history/$groupId",
    screen: () =>
      organisation().then((m) => ({ component: m.GroupHistoryScreen, pending: m.GroupHistoryScreenSkeleton })),
    loader: ({ context, location, params }) => {
      requireUuid(params.groupId)
      return load(context, location, groupHistoryQuery(params.groupId as string))
    }
  }
]
