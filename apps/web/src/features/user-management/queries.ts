import { listUsers } from "@csk-hub/api-client"
import { queryOptions } from "@tanstack/react-query"
import { read } from "@/core/api-client/result"
import type { UserListItem } from "./UserList"

export const usersQuery = queryOptions({
  queryKey: ["users"],
  queryFn: async (): Promise<UserListItem[]> =>
    (await read(listUsers())).items.map((item) => ({ ...item, createdAt: new Date(item.createdAt) }))
})
