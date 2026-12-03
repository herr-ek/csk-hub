import {
  getAdminOverview,
  getBoardRoster,
  getChoirPositionsRoster,
  getChoirsRoster,
  getCommitteesRoster,
  getGigGroup,
  getGigGroups,
  getGroupHistory
} from "@csk-hub/api-client"
import { queryOptions } from "@tanstack/react-query"
import { browserApiClient as client } from "@/core/api-client/browser"
import { read } from "@/core/api-client/result"

/** Every organisation read, so a change to the organisation refreshes them together. */
export const organisationQueryKey = ["organisation"] as const

/** What needs attention this year; null attention for an Admin who may not manage the organisation. */
export const adminOverviewQuery = queryOptions({
  queryKey: [...organisationQueryKey, "overview"],
  queryFn: () => read(getAdminOverview({ client }))
})

export const choirsRosterQuery = queryOptions({
  queryKey: [...organisationQueryKey, "choirs"],
  queryFn: () => read(getChoirsRoster({ client }))
})

/** One year of the Board; without a year, or with one out of reach, the current year. */
export function boardRosterQuery(year?: string) {
  return queryOptions({
    queryKey: [...organisationQueryKey, "board", year ?? null],
    queryFn: () => read(getBoardRoster({ client, query: { year } }))
  })
}

export const choirPositionsRosterQuery = queryOptions({
  queryKey: [...organisationQueryKey, "choir-positions"],
  queryFn: () => read(getChoirPositionsRoster({ client }))
})

/** One year's committees and the ongoing Groups; without a year, or with one out of reach, the current year. */
export function committeesRosterQuery(year?: string) {
  return queryOptions({
    queryKey: [...organisationQueryKey, "committees", year ?? null],
    queryFn: () => read(getCommitteesRoster({ client, query: { year } }))
  })
}

export const gigGroupsQuery = queryOptions({
  queryKey: [...organisationQueryKey, "gig-groups"],
  queryFn: () => read(getGigGroups({ client }))
})

export function gigGroupQuery(groupId: string) {
  return queryOptions({
    queryKey: [...organisationQueryKey, "gig-groups", groupId],
    queryFn: () => read(getGigGroup({ client, path: { groupId } }))
  })
}

export function groupHistoryQuery(groupId: string) {
  return queryOptions({
    queryKey: [...organisationQueryKey, "history", groupId],
    queryFn: () => read(getGroupHistory({ client, path: { groupId } }))
  })
}

/** The `?year=` of a year-by-year page. */
export function yearSearch(search: Record<string, string | string[] | undefined>) {
  return typeof search.year === "string" ? search.year : undefined
}
