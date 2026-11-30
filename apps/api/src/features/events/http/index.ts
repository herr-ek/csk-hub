import { createRouter } from "@/core/http"
import { registerAbsenceReasonRoutes } from "./absence-reasons"
import { registerCalendarRoutes } from "./calendar"
import { registerEventRoutes } from "./events"
import { registerLocationRoutes } from "./locations"
import { registerRehearsalRoutes } from "./rehearsals"
import { registerEventResponseRoute } from "./responses"

export const eventsRouter = createRouter()

registerCalendarRoutes(eventsRouter)
registerEventRoutes(eventsRouter)
registerLocationRoutes(eventsRouter)
registerAbsenceReasonRoutes(eventsRouter)
registerRehearsalRoutes(eventsRouter)
registerEventResponseRoute(eventsRouter)
