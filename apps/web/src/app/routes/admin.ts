import {
  adminOverviewQuery,
  boardRosterQuery,
  choirPositionsRosterQuery,
  choirsRosterQuery,
  yearSearch
} from "@/features/org-structure/queries"
import { load, type Page } from "../pages"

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
  }
]
