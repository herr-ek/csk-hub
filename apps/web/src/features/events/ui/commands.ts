import { EVENT_VIOLATIONS, type EventViolation } from "@csk-hub/shared/features/events/model"
import { type CommandOptions, useCommandAction } from "@/core/api-client/command"
import type { ApiResult } from "@/core/api-client/result"
import { eventsQueryKey } from "../queries"

/**
 * How Events forms report a write: the Events rule the API named (its 409 code), and
 * `access-denied` for a refusal, besides the common failures.
 */
export const EVENT_COMMAND: CommandOptions<EventViolation | "access-denied"> = {
  kinds: EVENT_VIOLATIONS,
  denied: "access-denied"
}

const EVENTS_READS = [eventsQueryKey]

/**
 * A form action that sends the submitted form through the API and, once it succeeded, refreshes
 * every Events read. `then` runs after a success, with what the API answered.
 */
export function useEventAction<T>(
  send: (formData: FormData) => Promise<ApiResult<T>>,
  then?: (data: T | undefined) => void | Promise<void>
) {
  return useCommandAction(send, { ...EVENT_COMMAND, invalidate: EVENTS_READS, then })
}
