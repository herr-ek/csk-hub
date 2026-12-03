import { describe, expect, test } from "bun:test"
import { runCommand, sendCommand } from "./command"

function answer(status: number, error?: unknown, data?: unknown) {
  return Promise.resolve({ data, error, response: new Response(null, { status: status === 204 ? 204 : status }) })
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

describe("sendCommand", () => {
  test("keeps what a successful call answered", async () => {
    const { state, data } = await sendCommand(answer(200, undefined, { id: "location-1" }))

    expect(state).toMatchObject({ status: "success" })
    expect(data).toEqual({ id: "location-1" })
  })

  test("reports a refusal as the kind the form names for it, if it names one", async () => {
    const forbidden = () => answer(403, { code: "FORBIDDEN" })

    expect((await sendCommand(forbidden(), { denied: "access-denied" })).state).toEqual({
      status: "error",
      error: "access-denied"
    })
    expect((await sendCommand(forbidden())).state).toEqual({ status: "error", error: "unexpected" })
  })
})
