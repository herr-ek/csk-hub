import { searchBroadcastRecipients } from "@csk-hub/api-client"
import { queryOptions } from "@tanstack/react-query"
import { read } from "@/core/api-client/result"

export function broadcastRecipientsQuery(search = "") {
  return queryOptions({
    queryKey: ["broadcast-recipients", search],
    queryFn: ({ signal }) => read(searchBroadcastRecipients({ query: { search }, signal }))
  })
}
