import { createRoute, z } from "@hono/zod-openapi"
import type { Context } from "hono"
import {
  type ApiRouter,
  commandResponses,
  domainError,
  errorResponses,
  instant,
  jsonBody,
  jsonResponse,
  requireMember,
  validationFailure,
  zodIssues
} from "@/core/http"
import { GroupLabelSchema, NullableGroupLabelSchema } from "@/features/org-structure"
import { getEventManagementCapabilities, withEventPermission } from "../access"
import { createEvent, setEventLocation, updateEvent } from "../events"
import { changeEventStatus, deleteEvent } from "../lifecycle"
import { getEventEditor, getEventFormOptions } from "../read-models/editor/query"
import { listManagedEvents } from "../read-models/list/query"
import { getEventResponses } from "../read-models/responses/query"
import { eventChanged, eventsAccess, iso, permissionsOf } from "./context"
import { EventFormBodySchema, eventFormSchema } from "./event-input"
import { EventResponsesSchema } from "./responses"
import {
  commandEventIdParams,
  commandFailures,
  EventStatusSchema,
  EventTypeSchema,
  eventIdParams,
  ManagementCapabilitiesSchema,
  NullableEventDocumentSchema,
  ParticipationModeSchema,
  TargetSchema,
  violations,
  whenQuery
} from "./schemas"

const ManagedEventSchema = z
  .object({
    id: z.string(),
    title: z.string(),
    type: EventTypeSchema,
    status: EventStatusSchema,
    startsAt: instant(),
    endsAt: instant(),
    allDay: z.boolean(),
    organiserGroup: NullableGroupLabelSchema,
    targets: z.array(TargetSchema)
  })
  .openapi("ManagedEvent")

const ManagedEventsSchema = z
  .object({ items: z.array(ManagedEventSchema), permissions: ManagementCapabilitiesSchema })
  .openapi("ManagedEvents")

const FormOptionsSchema = z
  .object({
    locations: z.array(z.object({ id: z.string(), name: z.string(), active: z.boolean() })),
    groups: z
      .array(z.object({ id: z.string(), active: z.boolean(), label: GroupLabelSchema }))
      .openapi({ description: "Every Group the form may name, unsorted: clients sort by their own label." }),
    organiserGroupIds: z.array(z.string()).openapi({ description: "The Groups offered as the Organiser group." }),
    users: z
      .array(z.object({ id: z.string(), name: z.string(), email: z.string().nullable() }))
      .openapi({ description: "Emails only for Admins; null for everyone else." })
  })
  .openapi("EventFormOptions", { description: "Presentation only; every write validates its choices again." })

const FormValuesSchema = z
  .object({
    type: EventTypeSchema,
    title: z.string(),
    description: NullableEventDocumentSchema,
    allDay: z.boolean(),
    startsAt: z.string(),
    endsAt: z.string(),
    firstDay: z.string(),
    lastDay: z.string(),
    callTime: z.string(),
    respondBy: z.string(),
    participationMode: ParticipationModeSchema,
    locationId: z.string(),
    locationText: z.string(),
    organiserGroupId: z.string(),
    leaderUserId: z.string(),
    responsibleUserId: z.string(),
    contactName: z.string(),
    contactDetails: z.string(),
    costInfo: z.string(),
    targets: z.array(z.object({ groupId: z.string(), voiceFamily: z.string() })),
    details: z.array(z.object({ label: z.string(), value: z.string() }))
  })
  .openapi("EventFormValues", {
    description:
      "The stored Event in the form's terms: Stockholm wall-clock times, calendar dates, blanks as empty strings."
  })

const EventEditorSchema = z
  .object({
    id: z.string(),
    title: z.string(),
    status: EventStatusSchema,
    values: FormValuesSchema,
    options: FormOptionsSchema,
    impact: z
      .object({ responses: z.int(), registrations: z.int(), attendance: z.int() })
      .openapi({ description: "What deleting the Event removes with it." }),
    responses: EventResponsesSchema.openapi({
      description: "Every Response with its reason and comment, for Admins only; null for anyone else."
    })
  })
  .openapi("EventEditor")

function isUuid(value: string) {
  return z.uuid().safeParse(value).success
}

/** The Event form as the module's input, or the 400 explaining why there is none. */
function readForm(c: Context, body: z.infer<typeof EventFormBodySchema>) {
  const parsed = eventFormSchema.safeParse(body)
  if (parsed.success) return { input: parsed.data }
  return { failure: validationFailure(c, zodIssues(parsed.error)) }
}

export function registerEventRoutes(router: ApiRouter) {
  router.openapi(
    createRoute({
      method: "get",
      middleware: requireMember,
      path: "/events/managed",
      operationId: "listManagedEvents",
      summary: "The Events the caller may manage, upcoming soonest first or past most recent first.",
      tags: ["events"],
      request: {
        query: z.object({ when: whenQuery, status: EventStatusSchema.optional(), type: EventTypeSchema.optional() })
      },
      responses: {
        200: jsonResponse("The manageable Events.", ManagedEventsSchema),
        400: errorResponses[400],
        401: errorResponses[401]
      }
    }),
    async (c) => {
      const access = eventsAccess(c.var.services.database, c.var.actor)
      const filters = c.req.valid("query")
      const [rows, capabilities] = await Promise.all([
        listManagedEvents(access, { ...filters, now: new Date() }),
        getEventManagementCapabilities(access)
      ])
      return c.json(
        {
          items: rows.map((row) => ({ ...row, startsAt: iso(row.startsAt), endsAt: iso(row.endsAt) })),
          permissions: permissionsOf(capabilities)
        },
        200
      )
    }
  )

  router.openapi(
    createRoute({
      method: "get",
      middleware: requireMember,
      path: "/events/form-options",
      operationId: "getEventFormOptions",
      summary: "What the new Event form may choose from. Refused to a caller who may create no Event.",
      tags: ["events"],
      responses: {
        200: jsonResponse("The options.", FormOptionsSchema),
        401: errorResponses[401],
        403: errorResponses[403]
      }
    }),
    async (c) => {
      const access = eventsAccess(c.var.services.database, c.var.actor)
      const { canCreate, ...options } = await getEventFormOptions(access)
      if (!canCreate) return c.json({ code: "FORBIDDEN" as const }, 403)
      return c.json(options, 200)
    }
  )

  router.openapi(
    createRoute({
      method: "post",
      middleware: requireMember,
      path: "/events",
      operationId: "createEvent",
      summary: "Creates a Draft Event, organised by a Group the caller may organise for (any, for Admins).",
      tags: ["events"],
      request: jsonBody(EventFormBodySchema),
      responses: {
        201: jsonResponse("The new Event.", z.object({ id: z.string() }).openapi("CreatedEvent")),
        ...commandFailures
      }
    }),
    async (c) => {
      const access = eventsAccess(c.var.services.database, c.var.actor)
      const { input, failure } = readForm(c, c.req.valid("json"))
      if (failure) return failure
      const result = await withEventPermission(
        access,
        { action: "event.create", eventId: null, proposed: { organiserGroupId: input.organiserGroupId ?? null } },
        (database, actorId) => createEvent(database, { ...input, createdBy: actorId })
      )
      if (!result.success) return domainError(c, result.error)
      return c.json({ id: result.data.id }, 201)
    }
  )

  router.openapi(
    createRoute({
      method: "get",
      middleware: requireMember,
      path: "/events/{eventId}/editor",
      operationId: "getEventEditor",
      summary: "An Event as its managers edit it, with the form's options and what deleting it would remove.",
      description: "404 for an Event the caller may not manage, as for a missing one.",
      tags: ["events"],
      request: { params: eventIdParams },
      responses: {
        200: jsonResponse("The Event.", EventEditorSchema),
        401: errorResponses[401],
        404: errorResponses[404]
      }
    }),
    async (c) => {
      const access = eventsAccess(c.var.services.database, c.var.actor)
      const { eventId } = c.req.valid("param")
      const editor = isUuid(eventId) ? await getEventEditor(access, eventId) : null
      if (!editor) return c.json({ code: "NOT_FOUND" as const }, 404)
      const responses = await getEventResponses(access, { eventId })
      const { canCreate: _canCreate, ...options } = editor.options
      return c.json(
        {
          ...editor,
          options,
          responses: responses && {
            ...responses,
            responses: responses.responses.map((response) => ({ ...response, respondedAt: iso(response.respondedAt) }))
          }
        },
        200
      )
    }
  )

  router.openapi(
    createRoute({
      method: "put",
      middleware: requireMember,
      path: "/events/{eventId}",
      operationId: "updateEvent",
      summary: "Saves the whole Event form as one change. The status is untouched.",
      description: "The caller must manage the Event both as it is and as it would be after the change.",
      tags: ["events"],
      request: { params: commandEventIdParams, ...jsonBody(EventFormBodySchema) },
      responses: { ...commandResponses("Saved."), 409: violations }
    }),
    async (c) => {
      const access = eventsAccess(c.var.services.database, c.var.actor)
      const { eventId } = c.req.valid("param")
      const { input, failure } = readForm(c, c.req.valid("json"))
      if (failure) return failure
      const proposed = {
        organiserGroupId: input.organiserGroupId ?? null,
        type: input.type,
        targets: input.targets ?? []
      }
      const result = await withEventPermission(access, { action: "event.update", eventId, proposed }, (database) =>
        updateEvent(database, { ...input, eventId })
      )
      return eventChanged(c, result)
    }
  )

  router.openapi(
    createRoute({
      method: "post",
      middleware: requireMember,
      path: "/events/{eventId}/status",
      operationId: "changeEventStatus",
      summary: "Publishes, cancels or reinstates an Event. A Published Event never returns to Draft.",
      tags: ["events"],
      request: {
        params: commandEventIdParams,
        ...jsonBody(z.object({ status: EventStatusSchema }).openapi("EventStatusChange"))
      },
      responses: { ...commandResponses("Changed."), 409: violations }
    }),
    async (c) => {
      const access = eventsAccess(c.var.services.database, c.var.actor)
      const { eventId } = c.req.valid("param")
      const { status } = c.req.valid("json")
      const result = await withEventPermission(access, { action: "event.changeStatus", eventId }, (database) =>
        changeEventStatus(database, { eventId, status })
      )
      return eventChanged(c, result)
    }
  )

  router.openapi(
    createRoute({
      method: "delete",
      middleware: requireMember,
      path: "/events/{eventId}",
      operationId: "deleteEvent",
      summary: "Deletes an Event in any status with everything recorded for it; the editor's `impact` says what.",
      tags: ["events"],
      request: { params: commandEventIdParams },
      responses: { ...commandResponses("Deleted."), 409: violations }
    }),
    async (c) => {
      const access = eventsAccess(c.var.services.database, c.var.actor)
      const { eventId } = c.req.valid("param")
      const result = await withEventPermission(access, { action: "event.delete", eventId }, (database) =>
        deleteEvent(database, eventId)
      )
      return eventChanged(c, result)
    }
  )

  router.openapi(
    createRoute({
      method: "put",
      middleware: requireMember,
      path: "/events/{eventId}/location",
      operationId: "setEventLocation",
      summary: "Changes only an Event's Location, keeping everything else it has.",
      tags: ["events"],
      request: {
        params: commandEventIdParams,
        ...jsonBody(z.object({ locationId: z.uuid().nullable() }).openapi("EventLocationChange"))
      },
      responses: { ...commandResponses("Saved."), 409: violations }
    }),
    async (c) => {
      const access = eventsAccess(c.var.services.database, c.var.actor)
      const { eventId } = c.req.valid("param")
      const { locationId } = c.req.valid("json")
      const result = await withEventPermission(access, { action: "event.update", eventId }, (database) =>
        setEventLocation(database, { eventId, locationId })
      )
      return eventChanged(c, result)
    }
  )
}
