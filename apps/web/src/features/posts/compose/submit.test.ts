import { describe, expect, test } from "bun:test"
import { type PostFormValues, postCommandFailure, postFormFailure } from "./submit"

const values: PostFormValues = { title: "Notice", body: "{}", publisherGroupId: "", audienceAll: false, targets: [] }

function answered(status: number, error?: unknown) {
  return { response: new Response(null, { status }), error }
}

describe("a refused Post write as the form shows it", () => {
  test("an incomplete audience row is pointed at beside that row", () => {
    const issues = [{ path: ["targets", 2], code: "validation.audienceTargetIncomplete" }]
    expect(postFormFailure(answered(400, { code: "VALIDATION_FAILED", issues }), values)).toEqual({
      status: "error",
      error: "formInvalid",
      values,
      targetErrors: [2]
    })
  })

  test("a publish without an audience is an Audience error", () => {
    const issues = [{ path: ["targets"], code: "validation.audienceRequired" }]
    expect(postFormFailure(answered(400, { code: "VALIDATION_FAILED", issues }), values)).toEqual({
      status: "error",
      error: "formInvalid",
      values,
      audienceRequired: true
    })
  })

  test("permission, missing Post, a newer revision and anything else each say what happened", () => {
    expect(postFormFailure(answered(403, { code: "FORBIDDEN" }), values).error).toBe("writeUnauthorized")
    expect(postFormFailure(answered(404, { code: "NOT_FOUND" }), values).error).toBe("postUnavailable")
    expect(postFormFailure(answered(409, { code: "POST_CHANGED" }), values).error).toBe("editConflict")
    expect(postFormFailure(answered(409, { code: "SOMETHING_NEW" }), values).error).toBe("saveFailed")
    expect(postFormFailure(answered(500, { code: "INTERNAL" }), values).error).toBe("saveFailed")
  })

  test("recall and discard name their own failure", () => {
    expect(postCommandFailure(answered(409, { code: "POST_CHANGED" }), "unpublish")).toEqual({
      status: "error",
      error: "commandConflict"
    })
    expect(postCommandFailure(answered(500), "unpublish")).toEqual({ status: "error", error: "unpublishFailed" })
    expect(postCommandFailure({}, "discard")).toEqual({ status: "error", error: "discardFailed" })
    expect(postCommandFailure(answered(403), "discard")).toEqual({ status: "error", error: "writeUnauthorized" })
  })
})
