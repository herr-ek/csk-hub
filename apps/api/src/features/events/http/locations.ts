import { SHORT_TEXT_MAX_LENGTH, URL_MAX_LENGTH } from "@csk-hub/shared/features/events/limits"
import { createRoute, z } from "@hono/zod-openapi"
import {
  commandResponses,
  createRouter,
  domainError,
  errorResponses,
  jsonBody,
  jsonResponse,
  requireMember
} from "@/core/http"
import { archiveLocation, createLocation, updateLocation } from "../locations"
import { listLocations } from "../read-models/locations/query"
import { eventAdministrator, eventChanged, eventsAccess, refused } from "./context"
import { commandFailures, violations } from "./schemas"

const LocationBodySchema = z
  .object({
    name: z.string().max(SHORT_TEXT_MAX_LENGTH),
    address: z.string().max(SHORT_TEXT_MAX_LENGTH).optional(),
    mapUrl: z.string().max(URL_MAX_LENGTH).optional()
  })
  .openapi("LocationInput")

const LocationsSchema = z
  .object({
    items: z.array(
      z.object({
        id: z.string(),
        name: z.string(),
        address: z.string().nullable(),
        mapUrl: z.string().nullable(),
        active: z.boolean(),
        eventCount: z.int()
      })
    )
  })
  .openapi("Locations", { description: "Active ones first." })

const locationIdParams = z.object({ locationId: z.uuid() })

const listLocationsRoute = createRoute({
  method: "get",
  middleware: [requireMember, eventAdministrator] as const,
  path: "/events/locations",
  operationId: "listLocations",
  summary: "Every Location with how many Events use it. Admin-only.",
  tags: ["events"],
  responses: {
    200: jsonResponse("The Locations.", LocationsSchema),
    401: errorResponses[401],
    403: errorResponses[403]
  }
})

const createLocationRoute = createRoute({
  method: "post",
  middleware: [requireMember, eventAdministrator] as const,
  path: "/events/locations",
  operationId: "createLocation",
  summary: "Adds a Location. Names are unique among active Locations. Admin-only.",
  tags: ["events"],
  request: jsonBody(LocationBodySchema),
  responses: {
    201: jsonResponse("The new Location.", z.object({ id: z.string() }).openapi("CreatedLocation")),
    ...commandFailures
  }
})

const updateLocationRoute = createRoute({
  method: "put",
  middleware: [requireMember, eventAdministrator] as const,
  path: "/events/locations/{locationId}",
  operationId: "updateLocation",
  summary: "Changes an active Location; every Event using it shows the change. Admin-only.",
  tags: ["events"],
  request: { params: locationIdParams, ...jsonBody(LocationBodySchema) },
  responses: { ...commandResponses("Saved."), 409: violations }
})

const archiveLocationRoute = createRoute({
  method: "post",
  middleware: [requireMember, eventAdministrator] as const,
  path: "/events/locations/{locationId}/archive",
  operationId: "archiveLocation",
  summary: "Archives a Location: Events keep it, new ones cannot choose it. Admin-only.",
  tags: ["events"],
  request: { params: locationIdParams },
  responses: { ...commandResponses("Archived."), 409: violations }
})

/** The Locations an Event can take place at. */
export const locationsRouter = createRouter()
  .openapi(listLocationsRoute, async (c) => {
    return c.json({ items: await listLocations(eventsAccess(c.var.services.database, c.var.actor)) }, 200)
  })
  .openapi(createLocationRoute, async (c) => {
    const result = await createLocation(c.var.services.database, c.req.valid("json"))
    if (!result.success) return domainError(c, result.error)
    return c.json({ id: result.data.id }, 201)
  })
  .openapi(updateLocationRoute, async (c) => {
    const result = await updateLocation(c.var.services.database, {
      locationId: c.req.valid("param").locationId,
      ...c.req.valid("json")
    })
    return eventChanged(c, result)
  })
  .openapi(archiveLocationRoute, async (c) => {
    const result = await archiveLocation(c.var.services.database, c.req.valid("param").locationId)
    return refused(c, result) ?? c.body(null, 204)
  })
