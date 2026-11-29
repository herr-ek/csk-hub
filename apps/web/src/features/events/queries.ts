import type { EventFormValues } from "@csk-hub/shared/features/events/form-values"
import { EVENT_STATUSES, EVENT_TYPES, type EventStatus, type EventType } from "@csk-hub/shared/features/events/model"
import type { RichTextDocument } from "@csk-hub/shared/features/rich-text/document"
import { queryOptions } from "@tanstack/react-query"
import { z } from "zod"
import { browserApiClient as client } from "@/core/api-client/browser"
import {
  getEventEditor,
  getEventFormOptions,
  getEventPage,
  getRehearsalSchedule,
  listAbsenceReasons,
  listLocations,
  listManagedEvents,
  listUpcomingEvents
} from "@/core/api-client/generated"
import { type QueryData, read } from "@/core/api-client/result"

type Search = Record<string, string | string[] | undefined>

type Dated<T> = Omit<T, "startsAt" | "endsAt"> & { startsAt: Date; endsAt: Date }

function dated<T extends { startsAt: string; endsAt: string }>(item: T): Dated<T> {
  return { ...item, startsAt: new Date(item.startsAt), endsAt: new Date(item.endsAt) }
}

function dateOrNull(value: string | null) {
  return value ? new Date(value) : null
}

function one(search: Search, name: string) {
  const value = search[name]
  return typeof value === "string" ? value : undefined
}

/** Every Events read, so an Events change refreshes them together. */
export const eventsQueryKey = ["events"] as const

/** The caller's upcoming Events and their Events capabilities. */
export const upcomingEventsQuery = queryOptions({
  queryKey: [...eventsQueryKey, "upcoming"],
  queryFn: async () => {
    const upcoming = await read(listUpcomingEvents({ client }))
    return {
      events: upcoming.items.map((item) => ({
        ...dated(item),
        response: item.response && { answer: item.response.answer, respondBy: dateOrNull(item.response.respondBy) }
      })),
      permissions: upcoming.permissions
    }
  }
})

export type UpcomingEvent = QueryData<typeof upcomingEventsQuery>["events"][number]

export function eventPageQuery(eventId: string) {
  return queryOptions({
    queryKey: [...eventsQueryKey, "page", eventId],
    queryFn: async () => {
      const page = await read(getEventPage({ client, path: { eventId } }))
      const { responses } = page
      return {
        ...dated(page),
        description: page.description as RichTextDocument | null,
        callTime: dateOrNull(page.callTime),
        responses: responses && {
          ...responses,
          respondBy: dateOrNull(responses.respondBy),
          own: responses.own && { ...responses.own, respondedAt: new Date(responses.own.respondedAt) }
        }
      }
    }
  })
}

export type EventPage = QueryData<ReturnType<typeof eventPageQuery>>

/** The management list's filters, as its address carries them. */
export type EventListFilters = {
  /** Upcoming Events have not ended yet; past ones have. */
  when: "upcoming" | "past"
  status?: EventStatus
  type?: EventType
}

/** The filters an address asks for; anything unknown is ignored. */
export function eventListFilters(search: Search): EventListFilters {
  const status = EVENT_STATUSES.find((value) => value === one(search, "status"))
  const type = EVENT_TYPES.find((value) => value === one(search, "type"))
  return { when: one(search, "when") === "past" ? "past" : "upcoming", status, type }
}

/** The Events the caller may manage, and their Events capabilities. */
export function managedEventsQuery({ when, status, type }: EventListFilters) {
  return queryOptions({
    queryKey: [...eventsQueryKey, "managed", { when, status, type }],
    queryFn: async () => {
      const managed = await read(listManagedEvents({ client, query: { when, status, type } }))
      return { items: managed.items.map(dated), permissions: managed.permissions }
    }
  })
}

export type ManagedEvent = QueryData<ReturnType<typeof managedEventsQuery>>["items"][number]

export const eventFormOptionsQuery = queryOptions({
  queryKey: [...eventsQueryKey, "form-options"],
  queryFn: () => read(getEventFormOptions({ client }))
})

export type EventFormOptions = QueryData<typeof eventFormOptionsQuery>

export function eventEditorQuery(eventId: string) {
  return queryOptions({
    queryKey: [...eventsQueryKey, "editor", eventId],
    queryFn: async () => {
      const editor = await read(getEventEditor({ client, path: { eventId } }))
      return {
        ...editor,
        values: {
          ...editor.values,
          description: editor.values.description as RichTextDocument | null
        } as EventFormValues,
        responses: editor.responses && {
          ...editor.responses,
          responses: editor.responses.responses.map((response) => ({
            ...response,
            respondedAt: new Date(response.respondedAt)
          }))
        }
      }
    }
  })
}

export type EventEditor = QueryData<ReturnType<typeof eventEditorQuery>>

export const locationsQuery = queryOptions({
  queryKey: [...eventsQueryKey, "locations"],
  queryFn: async () => (await read(listLocations({ client }))).items
})

export type LocationRow = QueryData<typeof locationsQuery>[number]

export const absenceReasonsQuery = queryOptions({
  queryKey: [...eventsQueryKey, "absence-reasons"],
  queryFn: async () => (await read(listAbsenceReasons({ client }))).items
})

export type AbsenceReasonRow = QueryData<typeof absenceReasonsQuery>[number]

export type ScheduleFilters = { when: "upcoming" | "past"; choirGroupId?: string }

const uuid = z.uuid()

/** The schedule's filters an address asks for; anything unknown is ignored. */
export function scheduleFilters(search: Search): ScheduleFilters {
  const choir = one(search, "choir")
  return {
    when: one(search, "when") === "past" ? "past" : "upcoming",
    choirGroupId: choir && uuid.safeParse(choir).success ? choir : undefined
  }
}

export function rehearsalScheduleQuery({ when, choirGroupId }: ScheduleFilters) {
  return queryOptions({
    queryKey: [...eventsQueryKey, "rehearsal-schedule", { when, choirGroupId }],
    queryFn: async () => {
      const schedule = await read(getRehearsalSchedule({ client, query: { when, choir: choirGroupId } }))
      return { ...schedule, rehearsals: schedule.rehearsals.map(dated) }
    }
  })
}

export type RehearsalSchedule = QueryData<ReturnType<typeof rehearsalScheduleQuery>>
