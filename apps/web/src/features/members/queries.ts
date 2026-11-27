import { queryOptions } from "@tanstack/react-query"
import { browserApiClient as client } from "@/core/api-client/browser"
import { getMemberProfile, getProfileEditor, listMembers } from "@/core/api-client/generated"
import { read } from "@/core/api-client/result"

/** Every members read: saving a profile refreshes them all. */
export const membersQueryKey = ["members"] as const

/** A member's profile, the caller's own included, with the caller's permissions on it. */
export function memberProfileQuery(memberId: string) {
  return queryOptions({
    queryKey: [...membersQueryKey, "profile", memberId],
    queryFn: () => read(getMemberProfile({ client, path: { memberId } }))
  })
}

/** The voices the profile editor starts from. Only the member themself may open it. */
export function profileEditorQuery(memberId: string) {
  return queryOptions({
    queryKey: [...membersQueryKey, "profile-editor", memberId],
    queryFn: async () => (await read(getProfileEditor({ client, path: { memberId } }))).voices
  })
}

export type DirectorySearch = { query: string; page: number }

/** Reads a directory search from the page's query string, bounded as the API expects it. */
export function directorySearch(search: Record<string, unknown>): DirectorySearch {
  const requestedPage = typeof search.page === "string" ? Number(search.page) : 1
  return {
    query: typeof search.query === "string" ? search.query.trim().slice(0, 200) : "",
    page: Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1
  }
}

/** One page of the member directory. */
export function directoryQuery(search: DirectorySearch) {
  return queryOptions({
    queryKey: [...membersQueryKey, "directory", search],
    queryFn: () => read(listMembers({ client, query: search }))
  })
}
