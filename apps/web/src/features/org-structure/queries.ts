import type { IsoDate } from "@csk-hub/shared/core/org-structure"
import type {
  ChoirStructure,
  DependentAppointment,
  HelperNotices,
  Person,
  PositionSlot,
  YearContext
} from "@csk-hub/shared/features/org-structure/model"
import { queryOptions } from "@tanstack/react-query"
import { browserApiClient as client } from "@/core/api-client/browser"
import {
  getAdminOverview,
  getBoardRoster,
  getChoirPositionsRoster,
  getChoirsRoster,
  type OrganisationPermissions
} from "@/core/api-client/generated"
import { read } from "@/core/api-client/result"

/**
 * The contract spells the shared enums (Group types, Position codes, Voices) as their string
 * values; these read models name them as the enums the screens compare against. The API builds
 * its responses from these same types, so the cast only renames.
 */
function asReadModel<T>(response: unknown) {
  return response as T
}

type Permissions = { permissions: OrganisationPermissions }

export type ChoirsRoster = Permissions & {
  today: IsoDate
  choirs: ChoirStructure[]
  people: Person[]
  dependents: DependentAppointment[]
}

export type BoardRoster = Permissions &
  YearContext & {
    people: Person[]
    slots: PositionSlot[]
    helpers: HelperNotices
  }

export type ChoirPositionsRoster = Permissions &
  YearContext & {
    people: Person[]
    choirs: ChoirStructure[]
    slots: PositionSlot[]
    nextSlots: PositionSlot[]
    parents: PositionSlot[]
    helpers: HelperNotices
    nextHelpers: HelperNotices
  }

/** Every organisation read, so a change to the organisation refreshes them together. */
export const organisationQueryKey = ["organisation"] as const

/** What needs attention this year; null attention for an Admin who may not manage the organisation. */
export const adminOverviewQuery = queryOptions({
  queryKey: [...organisationQueryKey, "overview"],
  queryFn: () => read(getAdminOverview({ client }))
})

export const choirsRosterQuery = queryOptions({
  queryKey: [...organisationQueryKey, "choirs"],
  queryFn: async () => asReadModel<ChoirsRoster>(await read(getChoirsRoster({ client })))
})

/** One year of the Board; without a year, or with one out of reach, the current year. */
export function boardRosterQuery(year?: string) {
  return queryOptions({
    queryKey: [...organisationQueryKey, "board", year ?? null],
    queryFn: async () => asReadModel<BoardRoster>(await read(getBoardRoster({ client, query: { year } })))
  })
}

export const choirPositionsRosterQuery = queryOptions({
  queryKey: [...organisationQueryKey, "choir-positions"],
  queryFn: async () => asReadModel<ChoirPositionsRoster>(await read(getChoirPositionsRoster({ client })))
})

/** The `?year=` of a year-by-year page. */
export function yearSearch(search: Record<string, string | string[] | undefined>) {
  return typeof search.year === "string" ? search.year : undefined
}
