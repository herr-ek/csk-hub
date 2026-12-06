import { afterEach, beforeEach, expect, test } from "bun:test"
import { client } from "@csk-hub/api-client"
import { MutationObserver, QueryClient, type UseMutationOptions } from "@tanstack/react-query"
import type { CommandError } from "@/shared/forms/command-state"
import { addMembersMutation, fillPositionMutation, removeMemberMutation, renameGroupMutation } from "./mutations"

type Request = { method: string; path: string; body: unknown }

const requests: Request[] = []
const original = client.getConfig()
const Request_ = globalThis.Request

beforeEach(() => {
  requests.length = 0
  // The network is the boundary: the commands run against the real generated client.
  client.setConfig({
    baseUrl: "http://hub.test",
    fetch: Object.assign(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const request = new Request_(input, init)
        const text = await request.text()
        requests.push({ method: request.method, path: new URL(request.url).pathname, body: text && JSON.parse(text) })
        return Response.json({})
      },
      { preconnect: fetch.preconnect }
    )
  })
})
afterEach(() => {
  client.setConfig(original)
})

function run<Kind extends string, Input>(
  options: UseMutationOptions<unknown, CommandError<Kind>, Input>,
  input: NoInfer<Input>
) {
  return new MutationObserver(new QueryClient(), options).mutate(input)
}

test("a rename sends the dialog's group in the path and the trimmed name in the body", async () => {
  await run(renameGroupMutation, { groupId: "group-1", name: "  Altos  " })
  expect(requests).toEqual([
    { method: "PUT", path: "/api/v1/organisation/groups/group-1/name", body: { name: "Altos" } }
  ])
})

test("a cleared last day leaves the end open", async () => {
  await run(fillPositionMutation, {
    userId: "user-1",
    positionCode: "kassor",
    organisationYear: 2026,
    startDate: "2026-07-01",
    lastDay: ""
  })
  await run(removeMemberMutation, { membershipId: "membership-1", lastDay: "" })
  expect(requests.map(({ body }) => body)).toEqual([
    { userId: "user-1", positionCode: "kassor", organisationYear: 2026, startDate: "2026-07-01" },
    {}
  ])
})

test("adding members sends every picked person and the committee's year", async () => {
  await run(addMembersMutation, {
    type: "board",
    organisationYear: 2026,
    userIds: ["user-1", "user-2"],
    startDate: "2026-07-01",
    lastDay: "2027-06-30"
  })
  expect(requests).toEqual([
    {
      method: "POST",
      path: "/api/v1/organisation/group-members",
      body: {
        type: "board",
        organisationYear: 2026,
        userIds: ["user-1", "user-2"],
        startDate: "2026-07-01",
        lastDay: "2027-06-30"
      }
    }
  ])
})
