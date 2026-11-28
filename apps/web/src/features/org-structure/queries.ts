import type { IsoDate } from "@csk-hub/shared/core/org-structure"
import type {
  ChoirStructure,
  CommitteeOverview,
  DependentAppointment,
  GigGroup,
  GigGroupSummary,
  GroupHistory,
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
  getCommitteesRoster,
  getGigGroup,
  getGigGroups,
  getGroupHistory,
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

export type CommitteesRoster = Permissions &
  YearContext & {
    people: Person[]
    choirs: ChoirStructure[]
    committees: CommitteeOverview[]
    helpers: HelperNotices
  }

export type GigGroupList = Permissions & { gigGroups: GigGroupSummary[] }

export type GigGroupDetail = Permissions & { today: IsoDate; gigGroup: GigGroup; people: Person[] }

export type GroupHistoryDetail = Permissions & GroupHistory & { today: IsoDate }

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

/** One year's committees and the ongoing Groups; without a year, or with one out of reach, the current year. */
export function committeesRosterQuery(year?: string) {
  return queryOptions({
    queryKey: [...organisationQueryKey, "committees", year ?? null],
    queryFn: async () => asReadModel<CommitteesRoster>(await read(getCommitteesRoster({ client, query: { year } })))
  })
}

export const gigGroupsQuery = queryOptions({
  queryKey: [...organisationQueryKey, "gig-groups"],
  queryFn: async () => asReadModel<GigGroupList>(await read(getGigGroups({ client })))
})

export function gigGroupQuery(groupId: string) {
  return queryOptions({
    queryKey: [...organisationQueryKey, "gig-groups", groupId],
    queryFn: async () => asReadModel<GigGroupDetail>(await read(getGigGroup({ client, path: { groupId } })))
  })
}

export function groupHistoryQuery(groupId: string) {
  return queryOptions({
    queryKey: [...organisationQueryKey, "history", groupId],
    queryFn: async () => asReadModel<GroupHistoryDetail>(await read(getGroupHistory({ client, path: { groupId } })))
  })
}

/** The `?year=` of a year-by-year page. */
export function yearSearch(search: Record<string, string | string[] | undefined>) {
  return typeof search.year === "string" ? search.year : undefined
}
