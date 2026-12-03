import { afterEach, describe, expect, jest, mock, test } from "bun:test"
import { QueryClient, QueryObserver } from "@tanstack/react-query"

const getSession = mock(async (_options: unknown) => ({
  data: { user: { id: "member", banned: false }, session: { id: "session" } },
  error: null
}))
mock.module("./auth-client", () => ({ authClient: { getSession } }))
const { sessionQuery } = await import("./session")

const settled = () => new Promise<void>((resolve) => queueMicrotask(resolve)).then(() => Promise.resolve())

afterEach(() => {
  jest.useRealTimers()
  getSession.mockClear()
})

describe("the browser session", () => {
  test("is reloaded from the store every hour while the app is open, so Better Auth extends it", async () => {
    jest.useFakeTimers()
    const client = new QueryClient()
    const unsubscribe = new QueryObserver(client, sessionQuery).subscribe(() => {})
    await settled()
    expect(getSession).toHaveBeenCalledTimes(1)

    jest.advanceTimersByTime(60 * 60 * 1000)
    await settled()

    expect(getSession).toHaveBeenCalledTimes(2)
    expect(getSession).toHaveBeenLastCalledWith({
      query: { disableCookieCache: true },
      fetchOptions: { signal: expect.any(AbortSignal) }
    })
    unsubscribe()
  })
})
