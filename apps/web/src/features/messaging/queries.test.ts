import { afterEach, beforeEach, expect, test } from "bun:test"
import { client } from "@csk-hub/api-client"
import { InfiniteQueryObserver, QueryClient } from "@tanstack/react-query"
import { conversationQuery, conversationsQueryKey } from "./queries"

const conversationId = "9d5c7a3e-0a51-4a0e-9b2b-4f7c8a2e1f10"
/** The Conversation's history on the server, oldest first; a page holds the latest `pageSize` before `before`. */
let history: number[]
const pageSize = 2
const requested: (number | null)[] = []
const original = client.getConfig()

function page(before: number | null) {
  const window = history.filter((sequence) => before === null || sequence < before)
  const messages = window.slice(-pageSize)
  const hasOlder = window.length > pageSize
  const newestSequence = messages.at(-1) ?? 0
  return {
    kind: "direct",
    members: [],
    conversationId,
    otherMemberName: "Ada",
    otherMemberProfileId: null,
    canSend: true,
    messages: messages.map((sequence) => ({
      id: `message-${sequence}`,
      sequence,
      text: `Message ${sequence}`,
      sentAt: new Date(2026, 0, 1, 12, sequence).toISOString(),
      authorName: null,
      isOwnMessage: false
    })),
    hasOlder,
    nextBeforeSequence: hasOlder ? messages[0] : null,
    newestSequence,
    readToken: `token-${newestSequence}`
  }
}

beforeEach(() => {
  history = [1, 2, 3, 4, 5]
  requested.length = 0
  // The network is the boundary: the query runs against the real generated client.
  client.setConfig({
    baseUrl: "http://hub.test",
    fetch: Object.assign(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const before = new URL(new Request(input, init).url).searchParams.get("before")
        requested.push(before === null ? null : Number(before))
        return Response.json(page(before === null ? null : Number(before)))
      },
      { preconnect: fetch.preconnect }
    )
  })
})
afterEach(() => client.setConfig(original))

const sequences = (conversation?: { messages: { sequence: number }[] }) =>
  conversation?.messages.map((message) => message.sequence)

test("a Conversation opens on its newest Messages and loads older ones above them", async () => {
  const queryClient = new QueryClient()
  const observer = new InfiniteQueryObserver(queryClient, conversationQuery(conversationId))
  await observer.refetch()
  const first = observer.getCurrentResult()
  expect(sequences(first.data)).toEqual([4, 5])
  expect(first.hasNextPage).toBe(true)

  const older = await observer.fetchNextPage()
  expect(sequences(older.data)).toEqual([2, 3, 4, 5])
  const oldest = await observer.fetchNextPage()
  expect(sequences(oldest.data)).toEqual([1, 2, 3, 4, 5])
  expect(oldest.hasNextPage).toBe(false)
  expect(requested).toEqual([null, 4, 2])
})

test("a Messaging refresh fetches the newest Messages and keeps the older ones loaded", async () => {
  const queryClient = new QueryClient()
  const observer = new InfiniteQueryObserver(queryClient, conversationQuery(conversationId))
  const unsubscribe = observer.subscribe(() => {})
  try {
    await observer.refetch()
    await observer.fetchNextPage()
    history.push(6)

    await queryClient.invalidateQueries({ queryKey: conversationsQueryKey })

    // Both pages refetch, newest first, so the window stays whole: no gap, no repeat. It keeps its
    // length, so the oldest loaded Message moves back behind "Load older".
    const { data } = observer.getCurrentResult()
    expect(sequences(data)).toEqual([3, 4, 5, 6])
    expect(requested).toEqual([null, 4, null, 5])
    expect(observer.getCurrentResult().hasNextPage).toBe(true)
    // The read marker takes the newest page's sequence and token.
    expect(data).toMatchObject({ newestSequence: 6, readToken: "token-6" })
  } finally {
    unsubscribe()
  }
})
