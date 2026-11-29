import { describe, expect, test } from "bun:test"
import { parseSearch, stringifySearch } from "./AppRouter"

describe("the router's query strings", () => {
  test("keep plain string values, as bookmarks carry them", () => {
    expect(parseSearch("?q=tenor&page=2")).toEqual({ q: "tenor", page: "2" })
    expect(stringifySearch({ q: "tenor", page: 2, empty: undefined })).toBe("?q=tenor&page=2")
  })

  test("keep every value of a repeated key, as a signed OAuth request repeats them", () => {
    const search = "?ba_param=client_id&ba_param=scope&sig=abc"

    expect(parseSearch(search)).toEqual({ ba_param: ["client_id", "scope"], sig: "abc" })
    expect(stringifySearch(parseSearch(search))).toBe(search)
  })
})
