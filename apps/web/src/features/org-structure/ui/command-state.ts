import { ROUTES } from "@csk-hub/shared/core/navigation/site"
import type { OrgStructureViolation } from "@csk-hub/shared/core/org-structure"
import type { CommandState } from "@/shared/forms/command-state"

export type GroupCommandError = OrgStructureViolation | "invalid-input" | "unexpected"

export type GroupCommandState = CommandState<GroupCommandError>

export function groupHistoryPath(groupId: string) {
  return `${ROUTES.adminGroupHistory}/${groupId}`
}

/** `key` is the Group type, or an Other Group's id. */
export function committeePath(key: string, year?: number) {
  const path = `${ROUTES.adminCommittees}?committee=${encodeURIComponent(key)}`
  return year === undefined ? path : `${path}&year=${year}`
}

export function gigGroupPath(groupId: string) {
  return `${ROUTES.adminGigGroups}/${groupId}`
}
