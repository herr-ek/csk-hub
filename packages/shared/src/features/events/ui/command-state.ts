import { ROUTES } from "../../../core/navigation/site"
import type { CommandState } from "../../../shared/forms/command-state"
import type { EventViolation } from "../model"

export type EventCommandError = EventViolation | "invalid-input" | "access-denied" | "unexpected"

export type EventCommandState = CommandState<EventCommandError>

export function eventManagementPath(eventId: string) {
  return `${ROUTES.eventsManage}/${eventId}`
}
