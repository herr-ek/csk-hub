import {
  EVENT_STATUSES,
  EVENT_TYPES,
  EVENT_VIOLATIONS,
  type EventResult,
  type EventStatus,
  type EventType,
  MAX_SERIES_DATES,
  PARTICIPATION_MODES,
  type ParticipationMode,
  REHEARSAL_KINDS,
  type Weekday
} from "@csk-hub/shared/features/events/model"
import {
  DETAIL_LABEL_MAX_LENGTH,
  LONG_TEXT_MAX_LENGTH,
  SHORT_TEXT_MAX_LENGTH,
  TITLE_MAX_LENGTH,
  URL_MAX_LENGTH
} from "@csk-hub/shared/features/events/ui/limits"
import { VOICE_FAMILIES } from "@csk-hub/shared/features/voice/model"
import { RSVP_ANSWER_VALUES } from "@csk-hub/shared/shared/enum-values"
import { createRoute, z } from "@hono/zod-openapi"
import type { Context } from "hono"
import { createAuthorization } from "@/core/authz/authorization"
import {
  type ApiEnv,
  commandDone,
  createRouter,
  domainError,
  domainErrorResponse,
  errorResponses,
  instant,
  jsonBody,
  jsonResponse
} from "@/core/http"
import { GroupLabelSchema, NullableGroupLabelSchema } from "@/features/org-structure"
import { type EventsAccess, getEventManagementCapabilities, withEventPermission } from "../access"
import { getCurrentEventPage, listCurrentUpcomingEvents } from "../calendar/query"
import { createEvent, setEventLocation, updateEvent } from "../events"
import { changeEventStatus, deleteEvent } from "../lifecycle"
import { archiveLocation, createLocation, updateLocation } from "../locations"
import { listAbsenceReasons } from "../read-models/absence-reasons/query"
import { getEventEditor, getEventFormOptions } from "../read-models/editor/query"
import { listManagedEvents } from "../read-models/list/query"
import { listLocations } from "../read-models/locations/query"
import { getEventResponses } from "../read-models/responses/query"
import { getRehearsalSchedule } from "../read-models/schedule/query"
import { createScheduledSeries, previewRehearsalSeries, publishRehearsalDrafts } from "../rehearsal-schedule"
import { archiveAbsenceReason, createAbsenceReason, renameAbsenceReason, respondToEvent } from "../responses"
import { eventFormSchema } from "./event-input"

const EventTypeSchema = z.enum(EVENT_TYPES as [EventType, ...EventType[]])
const EventStatusSchema = z.enum(EVENT_STATUSES as [EventStatus, ...EventStatus[]])
const ParticipationModeSchema = z.enum(PARTICIPATION_MODES as [ParticipationMode, ...ParticipationMode[]])
const AnswerSchema = z.enum(RSVP_ANSWER_VALUES)
const VoiceFamilySchema = z.enum(VOICE_FAMILIES)
const RehearsalKindSchema = z.enum(REHEARSAL_KINDS)

// Inline rather than a named component: OpenAPI 3.0 cannot mark a `$ref` nullable, and every use is.
const NullableEventDocumentSchema = z.record(z.string(), z.unknown()).nullable().openapi({
  description:
    "An Event description: the editor's document (ProseMirror JSON) with emphasis, lists and links; null when empty."
})

const ManagementCapabilitiesSchema = z
  .object({
    create: z.boolean().openapi({ description: "May create an Event: an Admin, or an organiser of some Group." }),
    administer: z
      .boolean()
      .openapi({ description: "May administer every Event, the Locations and the Absence reasons." }),
    scheduleRehearsals: z.boolean().openapi({ description: "May use the Rehearsal schedule." })
  })
  .openapi("EventManagementCapabilities", { description: "UI hints; every operation checks again." })

const UpcomingEventSchema = z
  .object({
    id: z.string(),
    title: z.string(),
    type: EventTypeSchema,
    rehearsalKind: RehearsalKindSchema.nullable().openapi({ description: "Set exactly on a Rehearsal." }),
    status: z.enum(["Published", "Cancelled"]),
    startsAt: instant(),
    endsAt: instant(),
    allDay: z.boolean(),
    location: z
      .string()
      .nullable()
      .openapi({ description: "The Event's own location text when set, otherwise its Location's name." }),
    response: z
      .object({ answer: AnswerSchema.nullable(), respondBy: instant().nullable() })
      .nullable()
      .openapi({ description: "Set exactly on a Published Event that collects Responses; `answer` is the caller's." })
  })
  .openapi("UpcomingEvent")

const UpcomingEventsSchema = z
  .object({ items: z.array(UpcomingEventSchema), permissions: ManagementCapabilitiesSchema })
  .openapi("UpcomingEvents", { description: "Soonest first; an Event stays upcoming until it has ended." })

const TargetSchema = z.object({ group: NullableGroupLabelSchema, voiceFamily: VoiceFamilySchema.nullable() })

const OwnResponseSchema = z.object({
  answer: AnswerSchema,
  comment: z.string().nullable(),
  absenceReasonId: z.string().nullable(),
  reasonText: z.string().nullable(),
  respondedAt: instant(),
  late: z.boolean()
})

const EventPageSchema = z
  .object({
    id: z.string(),
    title: z.string(),
    type: EventTypeSchema,
    rehearsalKind: RehearsalKindSchema.nullable(),
    status: z.enum(["Published", "Cancelled"]),
    description: NullableEventDocumentSchema,
    startsAt: instant(),
    endsAt: instant(),
    allDay: z.boolean(),
    callTime: instant().nullable(),
    locationText: z.string().nullable(),
    location: z.object({ name: z.string(), address: z.string().nullable(), mapUrl: z.string().nullable() }).nullable(),
    organiserGroup: NullableGroupLabelSchema,
    details: z.array(z.object({ label: z.string(), value: z.string() })),
    leaderName: z.string().nullable(),
    responsibleName: z.string().nullable(),
    costInfo: z.string().nullable(),
    targets: z.array(TargetSchema).openapi({ description: "Unsorted; empty means everyone in CSK." }),
    permissions: z
      .object({
        manage: z.boolean().openapi({ description: "May open the Event's management page." }),
        respond: z.boolean().openapi({ description: "In the Audience of a Published Event that has not started." })
      })
      .openapi({ description: "UI hints; every operation checks again." }),
    responses: z
      .object({
        mode: ParticipationModeSchema,
        respondBy: instant().nullable(),
        own: OwnResponseSchema.nullable(),
        reasons: z.array(z.object({ id: z.string(), label: z.string() })).openapi({
          description: "The Absence reasons the caller may pick: the active ones and the one they already gave."
        }),
        summary: z
          .object({
            byAnswer: z.object({ Yes: z.array(z.string()), No: z.array(z.string()), Maybe: z.array(z.string()) }),
            notAnswered: z.int()
          })
          .nullable()
          .openapi({ description: "Names per answer; null on a Rehearsal for those who do not manage it." })
      })
      .nullable()
      .openapi({ description: "Null when the Event collects no Responses. Never carries others' comments or reasons." })
  })
  .openapi("EventPage", {
    description: "An Event as its Audience reads it. A Gig's external contact is never part of it."
  })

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

const EventResponsesSchema = z
  .object({
    counts: z.object({ Yes: z.int(), No: z.int(), Maybe: z.int() }),
    responses: z.array(
      z.object({
        userId: z.string().nullable().openapi({ description: "Null after Erasure." }),
        name: z.string().nullable(),
        answer: AnswerSchema,
        comment: z.string().nullable(),
        absenceReasonId: z.string().nullable(),
        reasonLabel: z.string().nullable(),
        reasonText: z.string().nullable(),
        respondedAt: instant(),
        late: z.boolean()
      })
    ),
    notAnswered: z.array(z.object({ id: z.string(), name: z.string() }))
  })
  .nullable()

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

const optionalText = (max: number) => z.string().max(max).optional()

const EventFormBodySchema = z
  .object({
    type: EventTypeSchema.optional(),
    title: z.string().max(TITLE_MAX_LENGTH),
    description: NullableEventDocumentSchema.optional(),
    schedule: z.union([
      z.object({ allDay: z.literal(false), startsAt: z.string().optional(), endsAt: z.string().optional() }),
      z.object({ allDay: z.literal(true), firstDay: z.string().optional(), lastDay: z.string().optional() })
    ]),
    callTime: z.string().optional(),
    respondBy: z.string().optional(),
    participationMode: ParticipationModeSchema.optional(),
    locationId: z.string().optional(),
    locationText: optionalText(SHORT_TEXT_MAX_LENGTH),
    organiserGroupId: z.string().optional(),
    rehearsal: z.object({ leaderUserId: z.string().optional() }),
    gig: z.object({
      responsibleUserId: z.string().optional(),
      contactName: optionalText(SHORT_TEXT_MAX_LENGTH),
      contactDetails: optionalText(LONG_TEXT_MAX_LENGTH)
    }),
    social: z.object({ costInfo: optionalText(LONG_TEXT_MAX_LENGTH) }),
    targets: z.array(z.object({ groupId: z.string().optional(), voiceFamily: VoiceFamilySchema.optional() })).max(50),
    details: z
      .array(z.object({ label: z.string().max(DETAIL_LABEL_MAX_LENGTH), value: z.string().max(LONG_TEXT_MAX_LENGTH) }))
      .max(50)
  })
  .openapi("EventForm", {
    description:
      "The Event form. Times are Stockholm wall-clock `YYYY-MM-DDTHH:mm`, days `YYYY-MM-DD`; a missing field is blank."
  })

const ResponseBodySchema = z
  .object({
    answer: AnswerSchema,
    comment: optionalText(LONG_TEXT_MAX_LENGTH),
    absenceReasonId: z.uuid().optional().openapi({ description: "A preset reason; only with No." }),
    reasonText: optionalText(SHORT_TEXT_MAX_LENGTH).openapi({ description: "The caller's own reason; only with No." })
  })
  .openapi("EventResponseInput")

const LocationBodySchema = z
  .object({
    name: z.string().max(SHORT_TEXT_MAX_LENGTH),
    address: optionalText(SHORT_TEXT_MAX_LENGTH),
    mapUrl: optionalText(URL_MAX_LENGTH)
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

const AbsenceReasonsSchema = z
  .object({
    items: z.array(z.object({ id: z.string(), label: z.string(), active: z.boolean(), responseCount: z.int() }))
  })
  .openapi("AbsenceReasons", { description: "Active ones first." })

const labelBody = z.object({ label: z.string().max(SHORT_TEXT_MAX_LENGTH) }).openapi("AbsenceReasonInput")

const RehearsalScheduleSchema = z
  .object({
    choirs: z
      .array(z.object({ id: z.string(), label: GroupLabelSchema }))
      .openapi({ description: "The active Choirs, unsorted." }),
    locations: z.array(z.object({ id: z.string(), name: z.string(), active: z.boolean() })),
    rehearsals: z.array(
      z.object({
        id: z.string(),
        title: z.string(),
        status: EventStatusSchema,
        startsAt: instant(),
        endsAt: instant(),
        locationId: z.string().nullable(),
        locationText: z.string().nullable(),
        seriesName: z.string(),
        choirGroupId: z.string(),
        choir: GroupLabelSchema
      })
    ),
    today: z.string().openapi({ description: "Today in Europe/Stockholm, the earliest day a Series may start." })
  })
  .openapi("RehearsalSchedule")

const eventIdParams = z.object({ eventId: z.string() })
const commandEventIdParams = z.object({ eventId: z.uuid() })
const locationIdParams = z.object({ locationId: z.uuid() })
const reasonIdParams = z.object({ reasonId: z.uuid() })
const whenQuery = z.enum(["upcoming", "past"]).default("upcoming")

const violations = {
  ...domainErrorResponse("EventViolation", EVENT_VIOLATIONS),
  description: "An Events rule refused the operation; nothing was saved."
}

const commandFailures = {
  400: errorResponses[400],
  401: errorResponses[401],
  403: errorResponses[403],
  409: violations
}

const routes = {
  listUpcomingEvents: createRoute({
    method: "get",
    path: "/events",
    operationId: "listUpcomingEvents",
    summary: "The caller's upcoming Events: Published and Cancelled ones in their Audience, never a Draft.",
    tags: ["events"],
    responses: { 200: jsonResponse("The caller's calendar.", UpcomingEventsSchema), 401: errorResponses[401] }
  }),
  listManagedEvents: createRoute({
    method: "get",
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
  getEventFormOptions: createRoute({
    method: "get",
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
  listLocations: createRoute({
    method: "get",
    path: "/events/locations",
    operationId: "listLocations",
    summary: "Every Location with how many Events use it. Admin-only.",
    tags: ["events"],
    responses: {
      200: jsonResponse("The Locations.", LocationsSchema),
      401: errorResponses[401],
      403: errorResponses[403]
    }
  }),
  createLocation: createRoute({
    method: "post",
    path: "/events/locations",
    operationId: "createLocation",
    summary: "Adds a Location. Names are unique among active Locations. Admin-only.",
    tags: ["events"],
    request: jsonBody(LocationBodySchema),
    responses: {
      201: jsonResponse("The new Location.", z.object({ id: z.string() }).openapi("CreatedLocation")),
      ...commandFailures
    }
  }),
  updateLocation: createRoute({
    method: "put",
    path: "/events/locations/{locationId}",
    operationId: "updateLocation",
    summary: "Changes an active Location; every Event using it shows the change. Admin-only.",
    tags: ["events"],
    request: { params: locationIdParams, ...jsonBody(LocationBodySchema) },
    responses: { 204: { description: "Saved." }, ...commandFailures }
  }),
  archiveLocation: createRoute({
    method: "post",
    path: "/events/locations/{locationId}/archive",
    operationId: "archiveLocation",
    summary: "Archives a Location: Events keep it, new ones cannot choose it. Admin-only.",
    tags: ["events"],
    request: { params: locationIdParams },
    responses: { 204: { description: "Archived." }, ...commandFailures }
  }),
  listAbsenceReasons: createRoute({
    method: "get",
    path: "/events/absence-reasons",
    operationId: "listAbsenceReasons",
    summary: "Every Absence reason with how many Responses give it. Admin-only.",
    tags: ["events"],
    responses: {
      200: jsonResponse("The Absence reasons.", AbsenceReasonsSchema),
      401: errorResponses[401],
      403: errorResponses[403]
    }
  }),
  createAbsenceReason: createRoute({
    method: "post",
    path: "/events/absence-reasons",
    operationId: "createAbsenceReason",
    summary: "Adds an Absence reason. Labels are unique among active ones. Admin-only.",
    tags: ["events"],
    request: jsonBody(labelBody),
    responses: {
      201: jsonResponse("The new Absence reason.", z.object({ id: z.string() }).openapi("CreatedAbsenceReason")),
      ...commandFailures
    }
  }),
  renameAbsenceReason: createRoute({
    method: "put",
    path: "/events/absence-reasons/{reasonId}",
    operationId: "renameAbsenceReason",
    summary: "Renames an active Absence reason; Responses giving it show the new label. Admin-only.",
    tags: ["events"],
    request: { params: reasonIdParams, ...jsonBody(labelBody) },
    responses: { 204: { description: "Saved." }, ...commandFailures }
  }),
  archiveAbsenceReason: createRoute({
    method: "post",
    path: "/events/absence-reasons/{reasonId}/archive",
    operationId: "archiveAbsenceReason",
    summary: "Archives an Absence reason: Responses keep it, it is no longer offered. Admin-only.",
    tags: ["events"],
    request: { params: reasonIdParams },
    responses: { 204: { description: "Archived." }, ...commandFailures }
  }),
  getRehearsalSchedule: createRoute({
    method: "get",
    path: "/events/rehearsal-schedule",
    operationId: "getRehearsalSchedule",
    summary: "The Choirs' Series Rehearsals the caller may schedule, with the Choirs and Locations to choose from.",
    description: "For Admins and current Position holders of an active Board group (`event.scheduleRehearsals`).",
    tags: ["events"],
    request: { query: z.object({ when: whenQuery, choir: z.uuid().optional() }) },
    responses: {
      200: jsonResponse("The schedule.", RehearsalScheduleSchema),
      400: errorResponses[400],
      401: errorResponses[401],
      403: errorResponses[403]
    }
  }),
  previewRehearsalSeries: createRoute({
    method: "post",
    path: "/events/rehearsal-schedule/preview",
    operationId: "previewRehearsalSeries",
    summary: "The dates a weekly Series would get, each flagged when the Choir already rehearses that day.",
    tags: ["events"],
    request: jsonBody(
      z
        .object({
          choirGroupId: z.uuid(),
          weekday: z.int().min(1).max(7).openapi({ description: "ISO weekday: 1 is Monday." }),
          firstDay: z.string(),
          lastDay: z.string()
        })
        .openapi("RehearsalSeriesPreviewInput")
    ),
    responses: {
      200: jsonResponse(
        "The dates, in order.",
        z
          .object({ dates: z.array(z.object({ date: z.string(), taken: z.boolean() })) })
          .openapi("RehearsalSeriesPreview")
      ),
      ...commandFailures
    }
  }),
  createRehearsalSeries: createRoute({
    method: "post",
    path: "/events/rehearsal-series",
    operationId: "createRehearsalSeries",
    summary: "Creates a Series of Draft Rehearsals for a whole Choir on the given dates, all or nothing.",
    tags: ["events"],
    request: jsonBody(
      z
        .object({
          name: z.string().max(SHORT_TEXT_MAX_LENGTH),
          choirGroupId: z.uuid(),
          title: z.string().max(TITLE_MAX_LENGTH),
          dates: z.array(z.string()).max(MAX_SERIES_DATES),
          startTime: z.string().openapi({ description: "Stockholm wall-clock `HH:mm`, the same on every date." }),
          endTime: z.string(),
          locationId: z.uuid().nullable()
        })
        .openapi("RehearsalSeriesInput")
    ),
    responses: {
      201: jsonResponse(
        "The new Series.",
        z.object({ seriesId: z.string(), count: z.int() }).openapi("CreatedRehearsalSeries")
      ),
      ...commandFailures
    }
  }),
  publishRehearsalDrafts: createRoute({
    method: "post",
    path: "/events/rehearsal-schedule/publish",
    operationId: "publishRehearsalDrafts",
    summary: "Publishes the listed Draft Rehearsals, all or nothing; any no longer a Draft is left as it is.",
    tags: ["events"],
    request: jsonBody(z.object({ eventIds: z.array(z.uuid()).min(1).max(200) }).openapi("PublishRehearsalDraftsInput")),
    responses: {
      200: jsonResponse("How many were published.", z.object({ published: z.int() }).openapi("PublishedRehearsals")),
      ...commandFailures
    }
  }),
  createEvent: createRoute({
    method: "post",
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
  getEventPage: createRoute({
    method: "get",
    path: "/events/{eventId}",
    operationId: "getEventPage",
    summary: "An Event as its Audience reads it, with the caller's own Response.",
    description:
      "A Draft, and any Event outside the caller's Audience unless they are an Admin or manage it, is 404 like a missing one.",
    tags: ["events"],
    request: { params: eventIdParams },
    responses: {
      200: jsonResponse("The Event.", EventPageSchema),
      401: errorResponses[401],
      404: errorResponses[404]
    }
  }),
  getEventEditor: createRoute({
    method: "get",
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
  updateEvent: createRoute({
    method: "put",
    path: "/events/{eventId}",
    operationId: "updateEvent",
    summary: "Saves the whole Event form as one change. The status is untouched.",
    description: "The caller must manage the Event both as it is and as it would be after the change.",
    tags: ["events"],
    request: { params: commandEventIdParams, ...jsonBody(EventFormBodySchema) },
    responses: { 204: { description: "Saved." }, ...commandFailures }
  }),
  changeEventStatus: createRoute({
    method: "post",
    path: "/events/{eventId}/status",
    operationId: "changeEventStatus",
    summary: "Publishes, cancels or reinstates an Event. A Published Event never returns to Draft.",
    tags: ["events"],
    request: {
      params: commandEventIdParams,
      ...jsonBody(z.object({ status: EventStatusSchema }).openapi("EventStatusChange"))
    },
    responses: { 204: { description: "Changed." }, ...commandFailures }
  }),
  deleteEvent: createRoute({
    method: "delete",
    path: "/events/{eventId}",
    operationId: "deleteEvent",
    summary: "Deletes an Event in any status with everything recorded for it; the editor's `impact` says what.",
    tags: ["events"],
    request: { params: commandEventIdParams },
    responses: { 204: { description: "Deleted." }, ...commandFailures }
  }),
  setEventLocation: createRoute({
    method: "put",
    path: "/events/{eventId}/location",
    operationId: "setEventLocation",
    summary: "Changes only an Event's Location, keeping everything else it has.",
    tags: ["events"],
    request: {
      params: commandEventIdParams,
      ...jsonBody(z.object({ locationId: z.uuid().nullable() }).openapi("EventLocationChange"))
    },
    responses: { 204: { description: "Saved." }, ...commandFailures }
  }),
  respondToEvent: createRoute({
    method: "post",
    path: "/events/{eventId}/response",
    operationId: "respondToEvent",
    summary: "Records or replaces the caller's Response. Only the Event's Audience may answer, before it starts.",
    tags: ["events"],
    request: { params: commandEventIdParams, ...jsonBody(ResponseBodySchema) },
    responses: {
      200: jsonResponse(
        "Saved; `late` when given after the respond-by deadline.",
        z.object({ late: z.boolean() }).openapi("EventResponseSaved")
      ),
      ...commandFailures
    }
  })
}

const iso = (date: Date) => date.toISOString()
const isoOrNull = (date: Date | null) => (date ? date.toISOString() : null)
const isUuid = (value: string) => z.uuid().safeParse(value).success

/**
 * The request's validated actor, and Events access that resolves the actor afresh inside each
 * transaction, as the module's protected reads and commands expect.
 */
async function caller(c: Context<ApiEnv>) {
  const { authorization } = await c.var.resolveRequest()
  const actor = authorization.requirePermission({ action: "app.access" })
  const access: EventsAccess = {
    database: c.var.database,
    authorize: createAuthorization({
      database: c.var.database,
      readSession: async () => ({ user: { id: actor.userId } })
    }).forCurrentRequest
  }
  return { authorization, actor, access }
}

/** The caller must hold `event.administer` before anything is read or written. */
async function administrator(c: Context<ApiEnv>) {
  const { authorization, access } = await caller(c)
  authorization.requirePermission({ action: "event.administer" })
  return access
}

/** A refused command's 409, or 204 after waking delivery for the change it committed. */
function eventChanged(c: Context<ApiEnv>, result: EventResult<unknown>) {
  if (!result.success) return domainError(c, result.error)
  c.var.scheduleDelivery()
  return commandDone(c)
}

/** A refused command's 409, or null when it succeeded. */
function refused(c: Context, result: EventResult<unknown>) {
  return result.success ? null : domainError(c, result.error)
}

/** The Event form as the module's input, or the 400 explaining why there is none. */
function readForm(c: Context, body: z.infer<typeof EventFormBodySchema>) {
  const parsed = eventFormSchema.safeParse(body)
  if (parsed.success) return { input: parsed.data }
  return {
    failure: c.json(
      {
        code: "VALIDATION_FAILED" as const,
        issues: parsed.error.issues.map((issue) => ({
          path: issue.path.filter((segment) => typeof segment !== "symbol"),
          code: issue.code
        }))
      },
      400
    )
  }
}

/** Events, Responses, Locations, Absence reasons and the Rehearsal schedule, mounted under `/api/v1`. */
export const eventsRouter = createRouter()

// Fixed paths first, so `/events/{eventId}` never claims them.
eventsRouter.openapi(routes.listUpcomingEvents, async (c) => {
  const { access } = await caller(c)
  const [{ events }, capabilities] = await Promise.all([
    listCurrentUpcomingEvents(new Date(), access),
    getEventManagementCapabilities(access)
  ])
  return c.json(
    {
      items: events.map((item) => ({
        ...item,
        startsAt: iso(item.startsAt),
        endsAt: iso(item.endsAt),
        response: item.response && { answer: item.response.answer, respondBy: isoOrNull(item.response.respondBy) }
      })),
      permissions: permissionsOf(capabilities)
    },
    200
  )
})

function permissionsOf(capabilities: Awaited<ReturnType<typeof getEventManagementCapabilities>>) {
  return {
    create: capabilities.canCreate,
    administer: capabilities.canAdminister,
    scheduleRehearsals: capabilities.canScheduleRehearsals
  }
}

eventsRouter.openapi(routes.listManagedEvents, async (c) => {
  const { access } = await caller(c)
  const filters = c.req.valid("query")
  const [rows, capabilities] = await Promise.all([
    listManagedEvents(filters, new Date(), access),
    getEventManagementCapabilities(access)
  ])
  return c.json(
    {
      items: rows.map((row) => ({ ...row, startsAt: iso(row.startsAt), endsAt: iso(row.endsAt) })),
      permissions: permissionsOf(capabilities)
    },
    200
  )
})

eventsRouter.openapi(routes.getEventFormOptions, async (c) => {
  const { access } = await caller(c)
  const { canCreate, ...options } = await getEventFormOptions(access)
  if (!canCreate) return c.json({ code: "FORBIDDEN" as const }, 403)
  return c.json(options, 200)
})

eventsRouter.openapi(routes.listLocations, async (c) => {
  const access = await administrator(c)
  return c.json({ items: await listLocations(access) }, 200)
})

eventsRouter.openapi(routes.createLocation, async (c) => {
  const { database } = await administrator(c)
  const result = await createLocation(database, c.req.valid("json"))
  if (!result.success) return domainError(c, result.error)
  return c.json({ id: result.data.id }, 201)
})

eventsRouter.openapi(routes.updateLocation, async (c) => {
  const { database } = await administrator(c)
  const result = await updateLocation(database, c.req.valid("param").locationId, c.req.valid("json"))
  return eventChanged(c, result)
})

eventsRouter.openapi(routes.archiveLocation, async (c) => {
  const { database } = await administrator(c)
  return refused(c, await archiveLocation(database, c.req.valid("param").locationId)) ?? commandDone(c)
})

eventsRouter.openapi(routes.listAbsenceReasons, async (c) => {
  const access = await administrator(c)
  return c.json({ items: await listAbsenceReasons(access) }, 200)
})

eventsRouter.openapi(routes.createAbsenceReason, async (c) => {
  const { database } = await administrator(c)
  const result = await createAbsenceReason(database, c.req.valid("json"))
  if (!result.success) return domainError(c, result.error)
  return c.json({ id: result.data.id }, 201)
})

eventsRouter.openapi(routes.renameAbsenceReason, async (c) => {
  const { database } = await administrator(c)
  const result = await renameAbsenceReason(database, c.req.valid("param").reasonId, c.req.valid("json"))
  return refused(c, result) ?? commandDone(c)
})

eventsRouter.openapi(routes.archiveAbsenceReason, async (c) => {
  const { database } = await administrator(c)
  return refused(c, await archiveAbsenceReason(database, c.req.valid("param").reasonId)) ?? commandDone(c)
})

eventsRouter.openapi(routes.getRehearsalSchedule, async (c) => {
  const { access } = await caller(c)
  const { when, choir } = c.req.valid("query")
  const schedule = await getRehearsalSchedule({ when, choirGroupId: choir }, new Date(), access)
  return c.json(
    {
      ...schedule,
      rehearsals: schedule.rehearsals.map((row) => ({ ...row, startsAt: iso(row.startsAt), endsAt: iso(row.endsAt) }))
    },
    200
  )
})

eventsRouter.openapi(routes.previewRehearsalSeries, async (c) => {
  const { access } = await caller(c)
  const input = c.req.valid("json")
  const result = await previewRehearsalSeries({ ...input, weekday: input.weekday as Weekday }, access)
  if (!result.success) return domainError(c, result.error)
  return c.json({ dates: result.data }, 200)
})

eventsRouter.openapi(routes.createRehearsalSeries, async (c) => {
  const { access } = await caller(c)
  const result = await createScheduledSeries(c.req.valid("json"), access)
  if (!result.success) return domainError(c, result.error)
  return c.json(result.data, 201)
})

eventsRouter.openapi(routes.publishRehearsalDrafts, async (c) => {
  const { access } = await caller(c)
  const result = await publishRehearsalDrafts(c.req.valid("json").eventIds, access)
  if (!result.success) return domainError(c, result.error)
  if (result.data > 0) c.var.scheduleDelivery()
  return c.json({ published: result.data }, 200)
})

eventsRouter.openapi(routes.createEvent, async (c) => {
  const { access } = await caller(c)
  const { input, failure } = readForm(c, c.req.valid("json"))
  if (failure) return failure
  const result = await withEventPermission(
    "event.create",
    null,
    { organiserGroupId: input.organiserGroupId ?? null },
    (database, actorId) => createEvent(database, { ...input, createdBy: actorId }),
    access
  )
  if (!result.success) return domainError(c, result.error)
  return c.json({ id: result.data.id }, 201)
})

eventsRouter.openapi(routes.getEventPage, async (c) => {
  const { access } = await caller(c)
  const page = await getCurrentEventPage(c.req.valid("param").eventId, new Date(), access)
  if (!page) return c.json({ code: "NOT_FOUND" as const }, 404)
  const { canManage, responses, ...rest } = page
  return c.json(
    {
      ...rest,
      startsAt: iso(page.startsAt),
      endsAt: iso(page.endsAt),
      callTime: isoOrNull(page.callTime),
      permissions: { manage: canManage, respond: responses?.canRespond ?? false },
      responses: responses && {
        mode: responses.mode,
        respondBy: isoOrNull(responses.respondBy),
        own: responses.own && { ...responses.own, respondedAt: iso(responses.own.respondedAt) },
        reasons: responses.reasons,
        summary: responses.summary
      }
    },
    200
  )
})

eventsRouter.openapi(routes.getEventEditor, async (c) => {
  const { access } = await caller(c)
  const { eventId } = c.req.valid("param")
  const editor = isUuid(eventId) ? await getEventEditor(eventId, access) : null
  if (!editor) return c.json({ code: "NOT_FOUND" as const }, 404)
  const responses = await getEventResponses(eventId, access)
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
})

eventsRouter.openapi(routes.updateEvent, async (c) => {
  const { access } = await caller(c)
  const { eventId } = c.req.valid("param")
  const { input, failure } = readForm(c, c.req.valid("json"))
  if (failure) return failure
  const result = await withEventPermission(
    "event.update",
    eventId,
    { organiserGroupId: input.organiserGroupId ?? null, type: input.type, targets: input.targets ?? [] },
    (database) => updateEvent(database, eventId, input),
    access
  )
  return eventChanged(c, result)
})

eventsRouter.openapi(routes.changeEventStatus, async (c) => {
  const { access } = await caller(c)
  const { eventId } = c.req.valid("param")
  const { status } = c.req.valid("json")
  const result = await withEventPermission(
    "event.changeStatus",
    eventId,
    undefined,
    (database) => changeEventStatus(database, eventId, status),
    access
  )
  return eventChanged(c, result)
})

eventsRouter.openapi(routes.deleteEvent, async (c) => {
  const { access } = await caller(c)
  const { eventId } = c.req.valid("param")
  const result = await withEventPermission(
    "event.delete",
    eventId,
    undefined,
    (database) => deleteEvent(database, eventId),
    access
  )
  return eventChanged(c, result)
})

eventsRouter.openapi(routes.setEventLocation, async (c) => {
  const { access } = await caller(c)
  const { eventId } = c.req.valid("param")
  const { locationId } = c.req.valid("json")
  const result = await withEventPermission(
    "event.update",
    eventId,
    undefined,
    (database) => setEventLocation(database, eventId, locationId),
    access
  )
  return eventChanged(c, result)
})

eventsRouter.openapi(routes.respondToEvent, async (c) => {
  // Only active identity: the module itself refuses anyone outside the Audience.
  const { actor, access } = await caller(c)
  const result = await respondToEvent(access.database, actor.userId, c.req.valid("param").eventId, c.req.valid("json"))
  if (!result.success) return domainError(c, result.error)
  return c.json({ late: result.data.late }, 200)
})
