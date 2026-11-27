import type { CommandState } from "@csk-hub/shared/shared/forms/command-state"
import { type ApiResult, errorKind } from "./result"

/** Failures every command can report besides its own domain kinds. */
export type CommonCommandError = "invalid-input" | "unexpected"

/**
 * Runs a write through the generated client and reports it as the `CommandState` command forms
 * show: success, the domain kind the API named (its 409 code, see `errorKind`), `invalid-input`
 * for a request that failed validation, or `unexpected` for anything else. A 401 also reloads the
 * session (`reloadSessionOnUnauthenticatedCommand`); the form only reports it as unexpected.
 *
 * `kinds` lists the domain kinds the form translates; any other code reads as `unexpected`.
 */
export async function runCommand<Kind extends string>(
  call: Promise<ApiResult<unknown>>,
  kinds: readonly Kind[] = []
): Promise<CommandState<Kind | CommonCommandError>> {
  let result: ApiResult<unknown>
  try {
    result = await call
  } catch {
    return { status: "error", error: "unexpected" }
  }
  if (result.response?.ok) return { status: "success", completedAt: Date.now() }
  const kind = errorKind(result.error)
  if (kind === "validation-failed") return { status: "error", error: "invalid-input" }
  const known = kinds.find((candidate) => candidate === kind)
  return { status: "error", error: known ?? "unexpected" }
}
