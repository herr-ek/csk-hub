import { getMemberProfile, getProfileEditor, listMembers } from "@csk-hub/api-client"
import { queryOptions } from "@tanstack/react-query"
import { z } from "zod"
import { browserApiClient as client } from "@/core/api-client/browser"
import { read } from "@/core/api-client/result"
import { searchParam } from "@/core/navigation/search"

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

/** The directory's address: `?query=` holds the search words and `?page=` a positive page number. */
export const directorySearch = z.object({
  query: searchParam(z.string()),
  page: searchParam(z.union([z.number(), z.string().transform(Number)]).pipe(z.int().positive()))
})

export type DirectorySearch = { query: string; page: number }

/** The directory search an address asks for, bounded as the API expects it. */
export function directoryRequest({ query, page }: z.output<typeof directorySearch>): DirectorySearch {
  return { query: query?.trim().slice(0, 200) ?? "", page: page ?? 1 }
}

/** One page of the member directory. */
export function directoryQuery(search: DirectorySearch) {
  return queryOptions({
    queryKey: [...membersQueryKey, "directory", search],
    queryFn: () => read(listMembers({ client, query: search }))
  })
}
