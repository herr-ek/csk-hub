import { describe, expect, test } from "bun:test"
import { conversationPath, parseSafeInternalPath } from "./navigation-utils"

describe("navigation paths", () => {
  test("encodes opaque Conversation IDs as a single path segment", () => {
    expect(conversationPath("conversation-1")).toBe("/messages/conversation-1")
    expect(conversationPath("id/with?query#fragment")).toBe("/messages/id%2Fwith%3Fquery%23fragment")
  })

  test("canonicalizes safe destinations while preserving query and hash", () => {
    expect(parseSafeInternalPath("/account/../me?tab=password#security")).toBe("/me?tab=password#security")
    expect(parseSafeInternalPath("//example.com/path")).toBeUndefined()
    expect(parseSafeInternalPath("/%2e%2e//example.com/path")).toBeUndefined()
    expect(parseSafeInternalPath("/\\\\example.com/path")).toBeUndefined()
    expect(parseSafeInternalPath("javascript:alert(1)")).toBeUndefined()
  })
})
