import type { CommandState } from "@csk-hub/shared/shared/forms/command-state"
import { type QueryKey, useQueryClient } from "@tanstack/react-query"
import { useCallback } from "react"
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
 * Runs a write through the generated client and reports it as the `CommandState` command forms
 * show, with what a successful call answered: success, the domain kind the API named (its 409
 * code, see `errorKind`), `invalid-input` for a request that failed validation, or `unexpected`
 * for anything else. A 401 also reloads the session (`reloadSessionOnUnauthenticatedCommand`);
 * the form only reports it as unexpected.
 */
export async function sendCommand<T, Kind extends string = never>(
  call: Promise<ApiResult<T>>,
  { kinds = [], denied }: CommandOptions<Kind> = {}
): Promise<{ state: CommandState<Kind | CommonCommandError>; data?: T }> {
  let result: ApiResult<T>
  try {
    result = await call
  } catch {
    return { state: { status: "error", error: "unexpected" } }
  }
  if (result.response?.ok) return { state: { status: "success", completedAt: Date.now() }, data: result.data }
  if (denied && result.response?.status === 403) return { state: { status: "error", error: denied } }
  const kind = errorKind(result.error)
  if (kind === "validation-failed") return { state: { status: "error", error: "invalid-input" } }
  const known = kinds.find((candidate) => candidate === kind)
  return { state: { status: "error", error: known ?? "unexpected" } }
}

/** `sendCommand` for a form that needs only the state. */
export async function runCommand<Kind extends string>(
  call: Promise<ApiResult<unknown>>,
  kinds: readonly Kind[] = []
): Promise<CommandState<Kind | CommonCommandError>> {
  return (await sendCommand(call, { kinds })).state
}

/**
 * A form action that sends its input through the API and, once it succeeded, refreshes the reads
 * under `invalidate`. `then` runs after a success, with what the API answered. Pass options that
 * keep their identity across renders, such as module constants.
 */
export function useCommandAction<Input, T, Kind extends string = never>(
  send: (input: Input) => Promise<ApiResult<T>>,
  {
    invalidate,
    then,
    ...options
  }: CommandOptions<Kind> & {
    invalidate: readonly QueryKey[]
    then?: (data: T | undefined) => void | Promise<void>
  }
) {
  const queryClient = useQueryClient()
  const { kinds, denied } = options
  return useCallback(
    async (_state: CommandState<Kind | CommonCommandError>, input: Input) => {
      const { state, data } = await sendCommand(send(input), { kinds, denied })
      if (state.status === "success") {
        // Not awaited: the form reports its success before the refreshed reads re-render the
        // page, which may replace the very dialog that ran the command.
        for (const queryKey of invalidate) void queryClient.invalidateQueries({ queryKey })
        await then?.(data)
      }
      return state
    },
    [send, then, kinds, denied, invalidate, queryClient]
  )
}
