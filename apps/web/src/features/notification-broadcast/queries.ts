import { searchBroadcastRecipients } from "@csk-hub/api-client"
import { queryOptions } from "@tanstack/react-query"
import { browserApiClient as client } from "@/core/api-client/browser"
import { read } from "@/core/api-client/result"

export function broadcastRecipientsQuery(search = "") {
  return queryOptions({
    queryKey: ["broadcast-recipients", search],
    queryFn: ({ signal }) => read(searchBroadcastRecipients({ client, query: { search }, signal }))
  })
}
