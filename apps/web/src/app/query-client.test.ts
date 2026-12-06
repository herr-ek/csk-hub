import { describe, expect, mock, test } from "bun:test"
import { ApiRequestError } from "@/core/api-client/result"
import { createQueryClient } from "./query-client"

describe("the app's query client", () => {
  test.each([403, 404])("drops cached data when a background refresh returns %s", async (status) => {
    const client = createQueryClient()
    const queryKey = ["cached-read"]
    client.setQueryData(queryKey, { title: "Previously visible" })

    const error = new ApiRequestError(status, { code: "NOT_FOUND" })
    await client.prefetchQuery({ queryKey, queryFn: () => Promise.reject(error) })

    expect(client.getQueryData(queryKey)).toBeUndefined()
    expect(client.getQueryState(queryKey)?.error).toBe(error)
  })

  test("does not retry a refused read, and never refetches on focus", async () => {
    const client = createQueryClient()
    const queryFn = mock(() => Promise.reject(new ApiRequestError(404, { code: "NOT_FOUND" })))

    await client.prefetchQuery({ queryKey: ["missing"], queryFn })

    expect(queryFn).toHaveBeenCalledTimes(1)
    expect(client.getDefaultOptions().queries?.refetchOnWindowFocus).toBe(false)
  })
})
