import { CommandError } from "@/shared/forms/command-state"
import { type ApiResult, errorKind } from "./result"

/** Failures every command can report besides its own domain kinds. */
export type CommonCommandError = "invalid-input" | "unexpected"

export type CommandOptions<Kind extends string> = {
  /** The domain kinds the form translates; any other code reads as `unexpected`. */
  kinds?: readonly Kind[]
  /** The kind a form shows for a 403, when it tells refusals apart. */
  denied?: Kind
}

/**
 * Unwraps a write for a mutation: what the API answered, or a `CommandError` naming the failure:
 * the domain kind the API named (its 409 code, see `errorKind`), the form's `denied` kind for a
 * 403, `invalid-input` for a request that failed validation, or `unexpected` for anything else.
 * A 401 also reloads the session (`connectSessionSync`); the form only reports it as unexpected.
 */
export async function command<T, Kind extends string = never>(
  call: Promise<ApiResult<T>>,
  { kinds = [], denied }: CommandOptions<Kind> = {}
): Promise<T> {
  let result: ApiResult<T>
  try {
    result = await call
  } catch {
    throw new CommandError("unexpected")
  }
  if (result.response?.ok) return result.data as T
  if (denied && result.response?.status === 403) throw new CommandError(denied)
  const kind = errorKind(result.error)
  if (kind === "validation-failed") throw new CommandError("invalid-input")
  throw new CommandError(kinds.find((candidate) => candidate === kind) ?? "unexpected")
}
