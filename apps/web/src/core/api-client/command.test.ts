import { describe, expect, test } from "bun:test"
import { CommandError } from "@/shared/forms/command-state"
import { command } from "./command"

function answer(status: number, error?: unknown, data?: unknown) {
  return Promise.resolve({ data, error, response: new Response(null, { status }) })
}

async function failure(call: Promise<unknown>) {
  try {
    await call
  } catch (error) {
    if (error instanceof CommandError) return error.kind
    throw error
  }
  throw new Error("The command succeeded")
}

describe("command", () => {
  test("resolves to what a successful call answered", async () => {
    expect(await command(answer(200, undefined, { id: "location-1" }))).toEqual({ id: "location-1" })
    expect(await command(answer(204))).toBeUndefined()
  })

  test("names a domain refusal the form knows by its kind", async () => {
    expect(await failure(command(answer(409, { code: "GROUP_NAME_TAKEN" }), { kinds: ["group-name-taken"] }))).toBe(
      "group-name-taken"
    )
  })

  test("reads a validation failure as invalid input and anything else as unexpected", async () => {
    expect(await failure(command(answer(400, { code: "VALIDATION_FAILED", issues: [] })))).toBe("invalid-input")
    expect(await failure(command(answer(409, { code: "SOMETHING_NEW" }), { kinds: ["group-name-taken"] }))).toBe(
      "unexpected"
    )
    expect(await failure(command(Promise.reject(new TypeError("offline"))))).toBe("unexpected")
  })

  test("reports a refusal as the kind the form names for it, if it names one", async () => {
    const forbidden = () => answer(403, { code: "FORBIDDEN" })

    expect(await failure(command(forbidden(), { denied: "access-denied" }))).toBe("access-denied")
    expect(await failure(command(forbidden()))).toBe("unexpected")
  })
})
