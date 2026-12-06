import { describe, expect, test } from "bun:test"
import { parseSafeInternalPath } from "./navigation-utils"

describe("navigation paths", () => {
  test("canonicalizes safe destinations while preserving query and hash", () => {
    expect(parseSafeInternalPath("/account/../me?tab=password#security")).toBe("/me?tab=password#security")
    expect(parseSafeInternalPath("//example.com/path")).toBeUndefined()
    expect(parseSafeInternalPath("/%2e%2e//example.com/path")).toBeUndefined()
    expect(parseSafeInternalPath("/\\\\example.com/path")).toBeUndefined()
    expect(parseSafeInternalPath("javascript:alert(1)")).toBeUndefined()
  })
})
