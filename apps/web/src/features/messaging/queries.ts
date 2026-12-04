import { getConversation, getConversationUnread, listConversations, searchMessageRecipients } from "@csk-hub/api-client"
import { type InfiniteData, infiniteQueryOptions, queryOptions, useQuery } from "@tanstack/react-query"
import { read } from "@/core/api-client/result"

/** Every Messaging read, so a Messaging change refreshes them together. */
export const conversationsQueryKey = ["conversations"] as const

export const inboxQuery = queryOptions({
  queryKey: [...conversationsQueryKey, "inbox"],
  queryFn: async () =>
    (await read(listConversations())).items.map((item) => ({ ...item, sentAt: new Date(item.sentAt) }))
})

/** The latest Messages before `before`, or the newest; with the Conversation and its read marker. */
async function conversationPage(conversationId: string, before: number | undefined) {
  const page = await read(getConversation({ path: { conversationId }, query: { before } }))
  return {
    ...page,
    nextBeforeSequence: page.nextBeforeSequence ?? undefined,
    readToken: page.readToken ?? undefined,
    messages: page.messages.map((item) => ({ ...item, sentAt: new Date(item.sentAt) }))
  }
}

/** The loaded pages as one Conversation: its Messages oldest first, and the newest page's read marker. */
function wholeConversation({ pages: [newest, ...older] }: InfiniteData<Awaited<ReturnType<typeof conversationPage>>>) {
  return { ...newest, messages: [...older.toReversed(), newest].flatMap((page) => page.messages) }
}

/**
 * A Conversation, opened on its newest Messages, with older pages loaded above them on request.
 * Older pages are the "next" pages: a refetch walks them from the newest page down, so after a new
 * Message the loaded window has no gap and no repeat, and keeps its number of pages.
 */
export function conversationQuery(conversationId: string) {
  return infiniteQueryOptions({
    queryKey: [...conversationsQueryKey, "conversation", conversationId],
    initialPageParam: undefined as number | undefined,
    queryFn: ({ pageParam }) => conversationPage(conversationId, pageParam),
    getNextPageParam: (page) => page.nextBeforeSequence,
    select: wholeConversation
  })
}

export const conversationUnreadQuery = queryOptions({
  queryKey: [...conversationsQueryKey, "unread"],
  queryFn: () => read(getConversationUnread())
})

/** The caller's unread Conversations, for the navigation badge; undefined while loading. */
export function useConversationUnreadCount() {
  return useQuery(conversationUnreadQuery).data?.count
}

/** Members to message, by name or username. */
export async function searchRecipients(query: string) {
  return (await read(searchMessageRecipients({ query: { query } }))).items
}
