import { afterEach, beforeEach, expect, test } from "bun:test"
import { client } from "@csk-hub/api-client"
import { MutationObserver, QueryClient, QueryObserver, type UseMutationOptions } from "@tanstack/react-query"
import { CommandError } from "@/shared/forms/command-state"
import { groupConversationMutation, sendMessageMutation, startConversationMutation } from "./mutations"
import { conversationsQueryKey, searchRecipients } from "./queries"

type Request = { method: string; path: string; body: unknown }

const requests: Request[] = []
let answer: () => Response
const original = client.getConfig()

beforeEach(() => {
  requests.length = 0
  answer = () => Response.json({ conversationId: "conversation-1" })
  // The network is the boundary: the commands run against the real generated client.
  client.setConfig({
    baseUrl: "http://hub.test",
    fetch: Object.assign(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const request = new Request_(input, init)
        const text = await request.text()
        requests.push({ method: request.method, path: new URL(request.url).pathname, body: text && JSON.parse(text) })
        return answer()
      },
      { preconnect: fetch.preconnect }
    )
  })
})
afterEach(() => {
  client.setConfig(original)
})

const Request_ = globalThis.Request

function form(values: Record<string, string>, memberIds: string[] = []) {
  const data = new FormData()
  for (const [name, value] of Object.entries(values)) data.set(name, value)
  for (const id of memberIds) data.append("memberIds", id)
  return data
}

let queryClient: QueryClient
beforeEach(() => {
  queryClient = new QueryClient()
})

function run<T, Kind extends string>(options: UseMutationOptions<T, CommandError<Kind>, FormData>, formData: FormData) {
  return new MutationObserver(queryClient, options).mutate(formData)
}

/** The kind a refused command names, as its form translates it. */
async function failure(command: Promise<unknown>) {
  try {
    await command
  } catch (error) {
    if (error instanceof CommandError) return error.kind
    throw error
  }
  throw new Error("The command succeeded")
}
const sending = { conversationId: "conversation-1", idempotencyKey: "intent-1", text: "Hello" }
const refusal = (status: number, code: string) => () => Response.json({ code }, { status })

test("sends the composer's Message and reports its Conversation", async () => {
  await expect(run(sendMessageMutation, form(sending))).resolves.toEqual({ conversationId: "conversation-1" })
  expect(requests).toEqual([
    {
      method: "POST",
      path: "/api/v1/conversations/conversation-1/messages",
      body: { text: "Hello", idempotencyKey: "intent-1" }
    }
  ])
})

test("a sent Message refreshes the Messaging reads without waiting for them", async () => {
  const inbox = [...conversationsQueryKey, "inbox"]
  queryClient.setQueryData(inbox, [])
  // A refresh that never arrives: the send would never settle if it waited for it.
  const unsubscribe = new QueryObserver(queryClient, {
    queryKey: inbox,
    queryFn: () => new Promise<never>(() => {}),
    staleTime: Number.POSITIVE_INFINITY
  }).subscribe(() => {})

  await run(sendMessageMutation, form(sending))

  expect(queryClient.getQueryState(inbox)?.fetchStatus).toBe("fetching")
  unsubscribe()
})

test("a failed send can be submitted again with the same idempotency key", async () => {
  answer = () => {
    throw new TypeError("Failed to fetch")
  }
  expect(await failure(run(sendMessageMutation, form(sending)))).toBe("unexpected")

  answer = () => Response.json({ conversationId: "conversation-1" })
  await run(sendMessageMutation, form(sending))
  expect(requests.map((request) => request.body)).toEqual([
    { text: "Hello", idempotencyKey: "intent-1" },
    { text: "Hello", idempotencyKey: "intent-1" }
  ])
})

test.each<[number, string, string]>([
  [401, "UNAUTHENTICATED", "sign-in-required"],
  [403, "CONVERSATION_SEND_FORBIDDEN", "conversation-send-forbidden"],
  [409, "IDEMPOTENCY_KEY_REUSED", "idempotency-key-reused"],
  [400, "VALIDATION_FAILED", "unexpected"],
  [403, "FORBIDDEN", "unexpected"],
  [500, "INTERNAL", "unexpected"]
])("reports a %i %s send as %s", async (status, code, error) => {
  answer = refusal(status, code)
  expect(await failure(run(sendMessageMutation, form(sending)))).toBe(error)
})

test("starting forwards every selection, the name and the first Message for the API to pick the kind", async () => {
  await run(
    startConversationMutation,
    form({ text: "Hello", name: "Planning", idempotencyKey: "intent-1" }, ["member-1", "member-2"])
  )
  expect(requests).toEqual([
    {
      method: "POST",
      path: "/api/v1/conversations",
      body: { memberIds: ["member-1", "member-2"], text: "Hello", name: "Planning", idempotencyKey: "intent-1" }
    }
  ])
})

test("no selected members cannot create a Conversation", async () => {
  expect(await failure(run(startConversationMutation, form({ text: "Hello" })))).toBe("recipient-required")
  expect(requests).toEqual([])
})

test("adding members forwards every selection", async () => {
  await run(groupConversationMutation, form({ operation: "add", conversationId: "group-1" }, ["member-1", "member-2"]))
  expect(requests).toEqual([
    { method: "POST", path: "/api/v1/conversations/group-1/members", body: { memberIds: ["member-1", "member-2"] } }
  ])
})

test("a failed member search is an error, so the picker offers a retry instead of showing no members", async () => {
  answer = refusal(500, "INTERNAL")
  await expect(searchRecipients("ada")).rejects.toThrow()
})

test("all Group Conversation commands report missing authentication", async () => {
  answer = refusal(401, "UNAUTHENTICATED")
  for (const operation of ["add", "rename", "leave"]) {
    expect(
      await failure(run(groupConversationMutation, form({ operation, conversationId: "group-1" }, ["member-1"])))
    ).toBe("sign-in-required")
  }
  expect(requests.map(({ method, path }) => `${method} ${path}`)).toEqual([
    "POST /api/v1/conversations/group-1/members",
    "PUT /api/v1/conversations/group-1/name",
    "POST /api/v1/conversations/group-1/leave"
  ])
})
