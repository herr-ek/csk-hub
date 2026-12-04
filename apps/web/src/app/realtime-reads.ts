import type { AffectedReads } from "@/core/realtime/ActivityConnection"
import { eventsQueryKey } from "@/features/events/queries"
import { conversationsQueryKey } from "@/features/messaging/queries"
import { newsFeedQueryKey, postsQueryKey, postUnreadQueryKey } from "@/features/posts/queries"

/**
 * The cached reads each real-time change affects. `unread.changed` is either feature's unread
 * state: the Conversations, and the News count and the feed's unread marks.
 * `notification.created` only shows its toast.
 */
export const affectedReads: AffectedReads = ({ kind }) => {
  if (kind === "message.created" || kind === "conversation.changed") return [conversationsQueryKey]
  if (kind === "unread.changed") return [conversationsQueryKey, postUnreadQueryKey, newsFeedQueryKey]
  if (kind === "posts.changed") return [postsQueryKey]
  if (kind === "events.changed") return [eventsQueryKey]
  return []
}
