import { createRoute } from "@tanstack/react-router"
import { createElement } from "react"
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
import type { SignedInRoute } from "../AppLayouts"
import { load, requireCapability, requireUuid } from "../pages"
import { routeSearch, withLazyScreen } from "./lazy-screen"

const events = () => import("@/features/events")

function eventListRoute<Path extends "/events/manage" | "/admin/events">(parent: SignedInRoute, path: Path) {
  return withLazyScreen(
    createRoute({
      getParentRoute: () => parent,
      path,
      validateSearch: routeSearch,
      loaderDeps: ({ search }) => ({ filters: eventListFilters(search) }),
      loader: async ({ context, location, deps: { filters } }) => {
        if (path === "/admin/events") await requireCapability(context, location, "administerEvents")
        return load(context, location, managedEventsQuery(filters))
      }
    }),
    async () => {
      const { EventsScreen, EventsScreenSkeleton } = await events()
      return { component: EventsScreen, pendingComponent: EventsScreenSkeleton }
    }
  )
}

function newEventRoute<Path extends "/events/manage/new" | "/admin/events/new">(parent: SignedInRoute, path: Path) {
  return withLazyScreen(
    createRoute({
      getParentRoute: () => parent,
      path,
      loader: async ({ context, location }) => {
        if (path === "/admin/events/new") await requireCapability(context, location, "administerEvents")
        return load(context, location, eventFormOptionsQuery)
      }
    }),
    async () => {
      const { NewEventScreen, NewEventScreenSkeleton } = await events()
      return { component: NewEventScreen, pendingComponent: NewEventScreenSkeleton }
    }
  )
}

async function eventEditorScreen(useEventParams: () => { eventId: string }) {
  const { EventScreen, EventScreenSkeleton } = await events()
  return {
    component: function EventEditorPage() {
      const { eventId } = useEventParams()
      return createElement(EventScreen, { eventId })
    },
    pendingComponent: EventScreenSkeleton
  }
}

export function eventRoutes(parent: SignedInRoute) {
  const eventPageRoute = createRoute({
    getParentRoute: () => parent,
    path: "/events/$eventId",
    loader: ({ context, location, params }) => load(context, location, eventPageQuery(requireUuid(params.eventId)))
  })

  const manageEventRoute = createRoute({
    getParentRoute: () => parent,
    path: "/events/manage/$eventId",
    loader: ({ context, location, params }) => load(context, location, eventEditorQuery(requireUuid(params.eventId)))
  })
  const adminEventRoute = createRoute({
    getParentRoute: () => parent,
    path: "/admin/events/$eventId",
    loader: async ({ context, location, params }) => {
      await requireCapability(context, location, "administerEvents")
      return load(context, location, eventEditorQuery(requireUuid(params.eventId)))
    }
  })

  return [
    withLazyScreen(
      createRoute({
        getParentRoute: () => parent,
        path: "/events",
        loader: ({ context, location }) => load(context, location, upcomingEventsQuery)
      }),
      async () => {
        const { UpcomingEventsScreen, UpcomingEventsScreenSkeleton } = await events()
        return { component: UpcomingEventsScreen, pendingComponent: UpcomingEventsScreenSkeleton }
      }
    ),
    eventListRoute(parent, "/events/manage"),
    newEventRoute(parent, "/events/manage/new"),
    withLazyScreen(
      createRoute({
        getParentRoute: () => parent,
        path: "/events/manage/rehearsals",
        validateSearch: routeSearch,
        loaderDeps: ({ search }) => ({ filters: scheduleFilters(search) }),
        loader: ({ context, location, deps: { filters } }) => load(context, location, rehearsalScheduleQuery(filters))
      }),
      async () => {
        const { RehearsalScheduleScreen, RehearsalScheduleScreenSkeleton } = await events()
        return { component: RehearsalScheduleScreen, pendingComponent: RehearsalScheduleScreenSkeleton }
      }
    ),
    withLazyScreen(manageEventRoute, () => eventEditorScreen(manageEventRoute.useParams)),
    withLazyScreen(eventPageRoute, async () => {
      const { EventPageScreen, EventPageScreenSkeleton } = await events()
      return {
        component: function EventPage() {
          const { eventId } = eventPageRoute.useParams()
          return createElement(EventPageScreen, { eventId })
        },
        pendingComponent: EventPageScreenSkeleton
      }
    }),
    eventListRoute(parent, "/admin/events"),
    newEventRoute(parent, "/admin/events/new"),
    withLazyScreen(
      createRoute({
        getParentRoute: () => parent,
        path: "/admin/events/locations",
        loader: async ({ context, location }) => {
          await requireCapability(context, location, "administerEvents")
          return load(context, location, locationsQuery)
        }
      }),
      async () => {
        const { LocationsScreen, LocationsScreenSkeleton } = await events()
        return { component: LocationsScreen, pendingComponent: LocationsScreenSkeleton }
      }
    ),
    withLazyScreen(
      createRoute({
        getParentRoute: () => parent,
        path: "/admin/events/absence-reasons",
        loader: async ({ context, location }) => {
          await requireCapability(context, location, "administerEvents")
          return load(context, location, absenceReasonsQuery)
        }
      }),
      async () => {
        const { AbsenceReasonsScreen, AbsenceReasonsScreenSkeleton } = await events()
        return { component: AbsenceReasonsScreen, pendingComponent: AbsenceReasonsScreenSkeleton }
      }
    ),
    withLazyScreen(adminEventRoute, () => eventEditorScreen(adminEventRoute.useParams))
  ] as const
}
