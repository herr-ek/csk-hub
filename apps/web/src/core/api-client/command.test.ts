import { describe, expect, test } from "bun:test"
import { runCommand } from "./command"

function answer(status: number, error?: unknown) {
  return Promise.resolve({ error, response: new Response(null, { status: status === 204 ? 204 : status }) })
}

describe("runCommand", () => {
  test("reports success", async () => {
    expect(await runCommand(answer(204))).toMatchObject({ status: "success" })
  })

  test("names a domain refusal the form knows by its kind", async () => {
    const state = await runCommand(answer(409, { code: "GROUP_NAME_TAKEN" }), ["group-name-taken"])

    expect(state).toEqual({ status: "error", error: "group-name-taken" })
  })

  test("reads a validation failure as invalid input and anything else as unexpected", async () => {
    expect(await runCommand(answer(400, { code: "VALIDATION_FAILED", issues: [] }))).toEqual({
      status: "error",
      error: "invalid-input"
    })
    expect(await runCommand(answer(409, { code: "SOMETHING_NEW" }), ["group-name-taken"])).toEqual({
      status: "error",
      error: "unexpected"
    })
    expect(await runCommand(Promise.reject(new TypeError("offline")))).toEqual({ status: "error", error: "unexpected" })
  })
})
