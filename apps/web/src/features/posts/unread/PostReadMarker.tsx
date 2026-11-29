import { useQueryClient } from "@tanstack/react-query"
import { useEffect } from "react"
import { browserApiClient as client } from "@/core/api-client/browser"
import { markPostRead } from "@/core/api-client/generated"
import { newsFeedQueryKey, postUnreadQueryKey } from "../queries"

/**
 * Marks the Post read once it is on screen. An effect rather than part of the page's load, so
 * preloading a Post does not mark it read before the User has opened it. The badge and the feed
 * the User came from refresh at once, without waiting for the live update.
 */
export function PostReadMarker({ postId }: { postId: string }) {
  const queryClient = useQueryClient()
  useEffect(() => {
    // A failure is the network; the badge simply stays until the next visit.
    markPostRead({ client, path: { postId } })
      .then(({ data }) => {
        if (!data?.changed) return
        void queryClient.invalidateQueries({ queryKey: postUnreadQueryKey })
        void queryClient.invalidateQueries({ queryKey: newsFeedQueryKey })
      })
      .catch(() => {})
  }, [postId, queryClient])
  return null
}
