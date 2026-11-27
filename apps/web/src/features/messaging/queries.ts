import { queryOptions, useQuery } from "@tanstack/react-query"
import { browserApiClient as client } from "@/core/api-client/browser"
import { getConversation, getConversationUnread, listConversations } from "@/core/api-client/generated"
import { read } from "@/core/api-client/result"

/** Every Messaging read, so a Messaging change refreshes them together. */
export const conversationsQueryKey = ["conversations"] as const

export const inboxQuery = queryOptions({
  queryKey: [...conversationsQueryKey, "inbox"],
  queryFn: async () =>
    (await read(listConversations({ client }))).items.map((item) => ({ ...item, sentAt: new Date(item.sentAt) }))
})

/** One window of a Conversation's history: the latest Messages, or those before a sequence. */
export function conversationQuery(conversationId: string, before?: number) {
  return queryOptions({
    queryKey: [...conversationsQueryKey, "conversation", conversationId, before ?? null],
    queryFn: async () => {
      const page = await read(getConversation({ client, path: { conversationId }, query: { before } }))
      return {
        ...page,
        nextBeforeSequence: page.nextBeforeSequence ?? undefined,
        readToken: page.readToken ?? undefined,
        messages: page.messages.map((item) => ({ ...item, sentAt: new Date(item.sentAt) }))
      }
    }
  })
}

/** Reads `?before=` as a positive Message sequence, ignoring anything else. */
export function beforeSequence(search: Record<string, string | string[] | undefined>) {
  const value = Array.isArray(search.before) ? search.before[0] : search.before
  if (!value || !/^\d+$/.test(value)) return undefined
  const sequence = Number(value)
  return Number.isSafeInteger(sequence) && sequence > 0 ? sequence : undefined
}

export const conversationUnreadQuery = queryOptions({
  queryKey: [...conversationsQueryKey, "unread"],
  queryFn: () => read(getConversationUnread({ client }))
})

/** The caller's unread Conversations, for the navigation badge; undefined while loading. */
export function useConversationUnreadCount() {
  return useQuery(conversationUnreadQuery).data?.count
}
