import { EVENT_VIOLATIONS, type EventViolation } from "@csk-hub/shared/features/events/model"
import type { EventCommandState } from "@csk-hub/shared/features/events/ui/command-state"
import { useQueryClient } from "@tanstack/react-query"
import { useCallback } from "react"
import { type ApiResult, errorKind } from "@/core/api-client/result"
import { eventsQueryKey } from "../queries"

/**
 * Reports a write as the state Events forms show: success, the Events rule the API named (its
 * 409 code), `access-denied` for a refusal, `invalid-input` for a request that failed validation,
 * or `unexpected`. A 401 reloads the session by itself.
 */
export async function eventCommand<T>(call: Promise<ApiResult<T>>): Promise<{ state: EventCommandState; data?: T }> {
  let result: ApiResult<T>
  try {
    result = await call
  } catch {
    return { state: { status: "error", error: "unexpected" } }
  }
  if (result.response?.ok) return { state: { status: "success", completedAt: Date.now() }, data: result.data }
  const status = result.response?.status
  if (status === 403) return { state: { status: "error", error: "access-denied" } }
  const kind = errorKind(result.error)
  if (status === 400 || kind === "validation-failed") return { state: { status: "error", error: "invalid-input" } }
  const violation = EVENT_VIOLATIONS.find((candidate): candidate is EventViolation => candidate === kind)
  return { state: { status: "error", error: violation ?? "unexpected" } }
}

/**
 * A form action that sends the submitted form through the API and, once it succeeded, refreshes
 * every Events read. `then` runs after a success, with what the API answered.
 */
export function useEventAction<T>(
  send: (formData: FormData) => Promise<ApiResult<T>>,
  then?: (data: T | undefined) => void | Promise<void>
) {
  const queryClient = useQueryClient()
  return useCallback(
    async (_state: EventCommandState, formData: FormData): Promise<EventCommandState> => {
      const { state, data } = await eventCommand(send(formData))
      if (state.status === "success") {
        // Not awaited: the form reports its success before the refreshed reads re-render the
        // page, which may replace the very dialog that ran the command.
        void queryClient.invalidateQueries({ queryKey: eventsQueryKey })
        await then?.(data)
      }
      return state
    },
    [send, then, queryClient]
  )
}

/** A field's text from a submitted form, or "" when it is missing. */
export function formText(formData: FormData, name: string) {
  const raw = formData.get(name)
  return typeof raw === "string" ? raw : ""
}
