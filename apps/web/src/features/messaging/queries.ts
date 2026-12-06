import { getConversation, getConversationUnread, listConversations } from "@csk-hub/api-client"
import { queryOptions, useQuery } from "@tanstack/react-query"
import { z } from "zod"
import { browserApiClient as client } from "@/core/api-client/browser"
import { read } from "@/core/api-client/result"
import { firstSearchParam } from "@/core/navigation/search"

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

/** A Conversation's address: `?before=` is a positive Message sequence, to show older Messages. */
export const conversationSearch = z.object({
  before: firstSearchParam(z.union([z.number(), z.string().regex(/^\d+$/).transform(Number)]).pipe(z.int().positive()))
})

export const conversationUnreadQuery = queryOptions({
  queryKey: [...conversationsQueryKey, "unread"],
  queryFn: () => read(getConversationUnread({ client }))
})

/** The caller's unread Conversations, for the navigation badge; undefined while loading. */
export function useConversationUnreadCount() {
  return useQuery(conversationUnreadQuery).data?.count
}
