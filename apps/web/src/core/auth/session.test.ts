import { afterEach, describe, expect, jest, mock, test } from "bun:test"
import { QueryClient, QueryObserver } from "@tanstack/react-query"

const getSession = mock(async (_options: unknown) => ({
  data: { user: { id: "member", banned: false }, session: { id: "session" } },
  error: null
}))
mock.module("./auth-client", () => ({ authClient: { getSession } }))
const { sessionQuery } = await import("./session")
const { createQueryClient } = await import("@/app/query-client")

const settled = () => new Promise<void>((resolve) => queueMicrotask(resolve)).then(() => Promise.resolve())

afterEach(() => {
  jest.useRealTimers()
  getSession.mockClear()
})

describe("the browser session", () => {
  test("an hourly account change clears existing reads and rechecks routing", async () => {
    jest.useFakeTimers()
    const changed = mock()
    const client = createQueryClient(() => {}, changed)
    const unsubscribe = new QueryObserver(client, sessionQuery).subscribe(() => {})
    await settled()
    client.setQueryData(["current-profile"], { userId: "member" })

    getSession.mockResolvedValueOnce({
      data: { user: { id: "another-member", banned: false }, session: { id: "another-session" } },
      error: null
    })
    jest.advanceTimersByTime(60 * 60 * 1000)
    await settled()

    expect(client.getQueryData(sessionQuery.queryKey)?.user.id).toBe("another-member")
    expect(client.getQueryData(["current-profile"])).toBeUndefined()
    expect(changed).toHaveBeenCalledTimes(1)
    unsubscribe()
  })

  test("is reloaded from the store every hour while the app is open, so Better Auth extends it", async () => {
    jest.useFakeTimers()
    const client = new QueryClient()
    const unsubscribe = new QueryObserver(client, sessionQuery).subscribe(() => {})
    await settled()
    expect(getSession).toHaveBeenCalledTimes(1)

    jest.advanceTimersByTime(60 * 60 * 1000)
    await settled()

    expect(getSession).toHaveBeenCalledTimes(2)
    expect(getSession).toHaveBeenLastCalledWith({ query: { disableCookieCache: true } })
    unsubscribe()
  })
})
