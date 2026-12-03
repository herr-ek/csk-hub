import { describe, expect, mock, test } from "bun:test"
import { QueryObserver } from "@tanstack/react-query"
import { ApiRequestError } from "@/core/api-client/result"
import { sessionQuery } from "@/core/auth/session"
import { createQueryClient } from "./query-client"

const unauthenticated = new ApiRequestError(401, { code: "UNAUTHENTICATED" })

describe("the app's query client", () => {
  test("a refreshed session for a different account clears existing reads and rechecks routing", async () => {
    const changed = mock()
    const client = createQueryClient(() => {}, changed)
    const queryKey = sessionQuery.queryKey
    await client.fetchQuery({
      queryKey,
      queryFn: async () => ({ user: { id: "member" }, session: { id: "session" } })
    })
    client.setQueryData(["current-profile"], { userId: "member" })

    const next = { user: { id: "another-member" }, session: { id: "another-session" } }
    await client.fetchQuery({ queryKey, queryFn: async () => next })

    expect(client.getQueryData(queryKey)?.user.id).toBe(next.user.id)
    expect(client.getQueryData(["current-profile"])).toBeUndefined()
    expect(changed).toHaveBeenCalledTimes(1)
  })

  test("reloads the session when a read on screen answers 401", async () => {
    const onUnauthenticated = mock()
    const client = createQueryClient(onUnauthenticated)
    const observer = new QueryObserver(client, {
      queryKey: ["on-screen"],
      queryFn: () => Promise.reject(unauthenticated)
    })
    let unsubscribe = () => {}
    await new Promise<void>((failed) => {
      unsubscribe = observer.subscribe((result) => {
        if (result.isError) failed()
      })
    })
    unsubscribe()

    expect(onUnauthenticated).toHaveBeenCalledTimes(1)
  })

  test("leaves a 401 from a read nobody watches to the page loader", async () => {
    const onUnauthenticated = mock()
    const client = createQueryClient(onUnauthenticated)

    await client.prefetchQuery({ queryKey: ["preloaded"], queryFn: () => Promise.reject(unauthenticated) })

    expect(onUnauthenticated).not.toHaveBeenCalled()
  })

  test("reloads the session when a mutation answers 401", async () => {
    const onUnauthenticated = mock()
    const client = createQueryClient(onUnauthenticated)

    await client
      .getMutationCache()
      .build(client, { mutationFn: () => Promise.reject(unauthenticated) })
      .execute(undefined)
      .catch(() => {})

    expect(onUnauthenticated).toHaveBeenCalledTimes(1)
  })

  test.each([403, 404])("drops cached data when a background refresh returns %s", async (status) => {
    const client = createQueryClient(() => {})
    const queryKey = ["cached-read"]
    client.setQueryData(queryKey, { title: "Previously visible" })

    const error = new ApiRequestError(status, { code: "NOT_FOUND" })
    await client.prefetchQuery({ queryKey, queryFn: () => Promise.reject(error) })

    expect(client.getQueryData(queryKey)).toBeUndefined()
    expect(client.getQueryState(queryKey)?.error).toBe(error)
  })

  test("does not retry a refused read, and never refetches on focus", async () => {
    const client = createQueryClient(() => {})
    const queryFn = mock(() => Promise.reject(new ApiRequestError(404, { code: "NOT_FOUND" })))

    await client.prefetchQuery({ queryKey: ["missing"], queryFn })

    expect(queryFn).toHaveBeenCalledTimes(1)
    expect(client.getDefaultOptions().queries?.refetchOnWindowFocus).toBe(false)
  })
})
