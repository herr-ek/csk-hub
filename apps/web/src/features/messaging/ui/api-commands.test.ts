import { afterEach, beforeEach, expect, test } from "bun:test"
import { browserApiClient } from "@/core/api-client/browser"
import {
  groupConversationCommand,
  searchRecipients,
  sendMessageCommand,
  startConversationCommand
} from "./api-commands"

type Request = { method: string; path: string; body: unknown }

const requests: Request[] = []
let answer: () => Response
const original = browserApiClient.getConfig()

beforeEach(() => {
  requests.length = 0
  answer = () => Response.json({ conversationId: "conversation-1" })
  // The network is the boundary: the commands run against the real generated client.
  browserApiClient.setConfig({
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
  browserApiClient.setConfig(original)
})

const Request_ = globalThis.Request

function form(values: Record<string, string>, memberIds: string[] = []) {
  const data = new FormData()
  for (const [name, value] of Object.entries(values)) data.set(name, value)
  for (const id of memberIds) data.append("memberIds", id)
  return data
}

const idle = { status: "idle" } as const
const sending = { conversationId: "conversation-1", idempotencyKey: "intent-1", text: "Hello" }
const refusal = (status: number, code: string) => () => Response.json({ code }, { status })

test("sends the composer's Message and reports its Conversation", async () => {
  await expect(sendMessageCommand(idle, form(sending))).resolves.toEqual({
    status: "success",
    conversationId: "conversation-1"
  })
  expect(requests).toEqual([
    {
      method: "POST",
      path: "/api/v1/conversations/conversation-1/messages",
      body: { text: "Hello", idempotencyKey: "intent-1" }
    }
  ])
})

test("a failed send keeps the text, and submitting again reuses the idempotency key", async () => {
  answer = () => {
    throw new TypeError("Failed to fetch")
  }
  await expect(sendMessageCommand(idle, form(sending))).resolves.toEqual({
    status: "error",
    error: "unexpected",
    text: "Hello"
  })

  answer = () => Response.json({ conversationId: "conversation-1" })
  await sendMessageCommand(idle, form(sending))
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
  expect<unknown>(await sendMessageCommand(idle, form(sending))).toEqual({ status: "error", error, text: "Hello" })
})

test("starting forwards every selection, the name and the first Message for the API to pick the kind", async () => {
  await startConversationCommand(
    idle,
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
  await expect(startConversationCommand(idle, form({ text: "Hello" }))).resolves.toMatchObject({
    status: "error",
    error: "recipient-required"
  })
  expect(requests).toEqual([])
})

test("adding members forwards every selection", async () => {
  await groupConversationCommand(idle, form({ operation: "add", conversationId: "group-1" }, ["member-1", "member-2"]))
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
    await expect(
      groupConversationCommand(idle, form({ operation, conversationId: "group-1" }, ["member-1"]))
    ).resolves.toMatchObject({ status: "error", error: "sign-in-required" })
  }
  expect(requests.map(({ method, path }) => `${method} ${path}`)).toEqual([
    "POST /api/v1/conversations/group-1/members",
    "PUT /api/v1/conversations/group-1/name",
    "POST /api/v1/conversations/group-1/leave"
  ])
})
