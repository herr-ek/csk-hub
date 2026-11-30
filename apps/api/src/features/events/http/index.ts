import { createRouter } from "@/core/http"
import { registerAbsenceReasonRoutes } from "./absence-reasons"
import { registerEventPageRoute, registerUpcomingEventsRoute } from "./calendar"
import { registerCreateEventRoute, registerEventCollectionRoutes, registerEventManagementRoutes } from "./events"
import { registerLocationRoutes } from "./locations"
import { registerRehearsalRoutes } from "./rehearsals"
import { registerEventResponseRoute } from "./responses"

export const eventsRouter = createRouter()

// Register fixed paths before /events/{eventId} so the Event page cannot claim them.
registerUpcomingEventsRoute(eventsRouter)
registerEventCollectionRoutes(eventsRouter)
registerLocationRoutes(eventsRouter)
registerAbsenceReasonRoutes(eventsRouter)
registerRehearsalRoutes(eventsRouter)
registerCreateEventRoute(eventsRouter)
registerEventPageRoute(eventsRouter)
registerEventManagementRoutes(eventsRouter)
registerEventResponseRoute(eventsRouter)
