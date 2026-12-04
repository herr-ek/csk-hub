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

type ConversationPage = Awaited<ReturnType<typeof conversationPage>>

/** The loaded pages as one Conversation: its Messages oldest first, and the newest page's read marker. */
function wholeConversation({ pages: [newest, ...older] }: InfiniteData<ConversationPage>) {
  return { ...newest, messages: [...older.toReversed(), newest].flatMap((page) => page.messages) }
}

/**
 * The newest Messages, reaching back at least to `oldestKept` when it is given. The newest page
 * then still covers every Message it held before, however many arrived since.
 */
async function newestPage(conversationId: string, oldestKept: number | undefined) {
  let page = await conversationPage(conversationId, undefined)
  while (oldestKept !== undefined && page.nextBeforeSequence !== undefined && page.nextBeforeSequence > oldestKept) {
    const older = await conversationPage(conversationId, page.nextBeforeSequence)
    page = { ...page, nextBeforeSequence: older.nextBeforeSequence, messages: [...older.messages, ...page.messages] }
  }
  return page
}

/**
 * A Conversation, opened on its newest Messages, with older pages loaded above them on request.
 * Older pages are the "next" pages. A refetch walks them from the newest page down and fetches as
 * many pages as were loaded, so the newest page grows to cover what it held before: otherwise each
 * new Message would push the oldest loaded one back behind "Load older". The window has no gap and
 * no repeat, and never shrinks.
 */
export function conversationQuery(conversationId: string) {
  const queryKey = [...conversationsQueryKey, "conversation", conversationId] as const
  return infiniteQueryOptions({
    queryKey,
    initialPageParam: undefined as number | undefined,
    queryFn: ({ client, pageParam }) => {
      if (pageParam !== undefined) return conversationPage(conversationId, pageParam)
      const loaded = client.getQueryData<InfiniteData<ConversationPage>>(queryKey)
      return newestPage(conversationId, loaded?.pages[0]?.messages[0]?.sequence)
    },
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
