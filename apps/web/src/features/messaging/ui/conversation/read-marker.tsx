import { useQueryClient } from "@tanstack/react-query"
import { useEffect } from "react"
import { browserApiClient } from "@/core/api-client/browser"
import { markConversationRead } from "@/core/api-client/generated"
import { conversationsQueryKey } from "../../queries"

export function ReadMarker({
  conversationId,
  sequence,
  token
}: {
  conversationId: string
  sequence: number
  token?: string
}) {
  const queryClient = useQueryClient()
  useEffect(() => {
    const mark = () => {
      if (!token || document.visibilityState !== "visible") return
      markConversationRead({ client: browserApiClient, path: { conversationId }, body: { sequence, token } })
        .then(({ data }) => {
          if (data?.changed) void queryClient.invalidateQueries({ queryKey: conversationsQueryKey })
        })
        .catch(() => {})
    }
    mark()
    document.addEventListener("visibilitychange", mark)
    return () => document.removeEventListener("visibilitychange", mark)
  }, [conversationId, sequence, token, queryClient])
  return null
}
