import {
  absenceReasonsQuery,
  eventEditorQuery,
  eventFormOptionsQuery,
  eventListFilters,
  eventPageQuery,
  locationsQuery,
  managedEventsQuery,
  rehearsalScheduleQuery,
  scheduleFilters,
  upcomingEventsQuery
} from "@/features/events/queries"
import { load, type Page, type PageLoaderArgs, requireCapability, requireUuid } from "../pages"

const events = () => import("@/features/events")

const list: Pick<Page, "screen" | "loader"> = {
  screen: () => events().then((m) => ({ component: m.EventsScreen, pending: m.EventsScreenSkeleton })),
  loader: ({ context, location, search }) => load(context, location, managedEventsQuery(eventListFilters(search)))
}

const newEvent: Pick<Page, "screen" | "loader"> = {
  screen: () => events().then((m) => ({ component: m.NewEventScreen, pending: m.NewEventScreenSkeleton })),
  // Refused, and so not found, for a caller who may create no Event.
  loader: ({ context, location }) => load(context, location, eventFormOptionsQuery)
}

const editor: Pick<Page, "screen" | "loader"> = {
  screen: () => events().then((m) => ({ component: m.EventScreen, pending: m.EventScreenSkeleton })),
  loader: ({ context, location, params }) => {
    const eventId = requireUuid(params.eventId)
    return load(context, location, eventEditorQuery(eventId))
  }
}

/** Admin pages: the same screens, shown only to Admins, who get the same answer for any Event. */
function administered(page: Pick<Page, "screen" | "loader">): Pick<Page, "screen" | "loader"> {
  return {
    screen: page.screen,
    loader: async (args: PageLoaderArgs) => {
      await requireCapability(args.context, args.location, "administerEvents")
      return page.loader?.(args)
    }
  }
}

export const eventPages: Page[] = [
  {
    path: "/events",
    screen: () =>
      events().then((m) => ({ component: m.UpcomingEventsScreen, pending: m.UpcomingEventsScreenSkeleton })),
    loader: ({ context, location }) => load(context, location, upcomingEventsQuery)
  },
  { path: "/events/manage", ...list },
  { path: "/events/manage/new", ...newEvent },
  {
    path: "/events/manage/rehearsals",
    screen: () =>
      events().then((m) => ({ component: m.RehearsalScheduleScreen, pending: m.RehearsalScheduleScreenSkeleton })),
    loader: ({ context, location, search }) => load(context, location, rehearsalScheduleQuery(scheduleFilters(search)))
  },
  { path: "/events/manage/$eventId", ...editor },
  {
    path: "/events/$eventId",
    screen: () => events().then((m) => ({ component: m.EventPageScreen, pending: m.EventPageScreenSkeleton })),
    loader: ({ context, location, params }) => {
      const eventId = requireUuid(params.eventId)
      return load(context, location, eventPageQuery(eventId))
    }
  },
  { path: "/admin/events", ...administered(list) },
  { path: "/admin/events/new", ...administered(newEvent) },
  {
    path: "/admin/events/locations",
    ...administered({
      screen: () => events().then((m) => ({ component: m.LocationsScreen, pending: m.LocationsScreenSkeleton })),
      loader: ({ context, location }) => load(context, location, locationsQuery)
    })
  },
  {
    path: "/admin/events/absence-reasons",
    ...administered({
      screen: () =>
        events().then((m) => ({ component: m.AbsenceReasonsScreen, pending: m.AbsenceReasonsScreenSkeleton })),
      loader: ({ context, location }) => load(context, location, absenceReasonsQuery)
    })
  },
  { path: "/admin/events/$eventId", ...administered(editor) }
]
