import type { ImportUserRow } from "@csk-hub/shared/features/user-management/import/schemas"
import { USER_COMMAND_VIOLATIONS, type UserCommandViolation } from "@csk-hub/shared/features/user-management/violations"
import { accessRoleNames } from "@csk-hub/shared/shared/roles"
import { browserApiClient as client } from "@/core/api-client/browser"
import { runCommand } from "@/core/api-client/command"
import { formValue, formValues } from "@/core/api-client/form"
import {
  activateUser,
  changeUserRoles,
  deactivateUser,
  eraseUser,
  type InviteUserError,
  importUsers as inviteRows,
  inviteUser,
  findExistingUserEmails as lookupEmails,
  resendInvitation,
  type UserImportResult
} from "@/core/api-client/generated"
import { type ApiResult, errorKind, read } from "@/core/api-client/result"

export type UserAction = "activate" | "deactivate" | "delete" | "invite" | "role"

const commandFailures = [...USER_COMMAND_VIOLATIONS, "user-not-found", "unavailable"] as const
const refusalLabels = {
  "user-not-found": "userNotFound",
  "already-active": "alreadyActive",
  "already-inactive": "alreadyInactive",
  "deactivate-first": "deactivateFirst",
  "confirmation-mismatch": "confirmationMismatch",
  "already-activated": "alreadyActivated",
  unavailable: "unavailable",
  "invalid-input": "unavailable",
  unexpected: "unavailable"
} as const satisfies Record<
  | Exclude<UserCommandViolation, "cannot-change-self" | "last-admin">
  | "user-not-found"
  | "unavailable"
  | "invalid-input"
  | "unexpected",
  string
>

const selfRefusals = {
  deactivate: "cannotDeactivateSelf",
  delete: "cannotEraseSelf",
  role: "cannotChangeOwnRole"
} as const
const lastAdminRefusals = {
  deactivate: "cannotDeactivateLastAdmin",
  delete: "cannotEraseLastAdmin",
  role: "cannotDemoteLastAdmin"
} as const

function send(action: UserAction, userId: string, formData: FormData): Promise<ApiResult<unknown>> {
  const path = { userId }
  switch (action) {
    case "activate":
      return activateUser({ client, path })
    case "deactivate":
      return deactivateUser({ client, path })
    case "delete":
      return eraseUser({ client, path, body: { confirmation: formValue(formData, "confirmation") } })
    case "invite":
      return resendInvitation({ client, path })
    case "role": {
      const selected = formValues(formData, "roles")
      return changeUserRoles({
        client,
        path,
        body: { roles: accessRoleNames.filter((role) => selected.includes(role)) }
      })
    }
  }
}

export async function userCommand(action: UserAction, userId: string, formData: FormData) {
  const result = await runCommand(send(action, userId, formData), commandFailures)
  if (result.status !== "error") return result
  const guarded = action === "deactivate" || action === "delete" || action === "role"
  if (result.error === "cannot-change-self") {
    return { status: "error" as const, error: guarded ? selfRefusals[action] : ("unavailable" as const) }
  }
  if (result.error === "last-admin") {
    return { status: "error" as const, error: guarded ? lastAdminRefusals[action] : ("unavailable" as const) }
  }
  return { status: "error" as const, error: refusalLabels[result.error] }
}

type AddUserError = "name-required" | "email-required" | "email-invalid" | "email-exists" | "create-failed" | "unknown"

export type AddUserState =
  | { status: "idle" }
  | { status: "error"; kind: AddUserError }
  | { status: "success" | "email-failed"; email: string }

function invitationError(error: InviteUserError | undefined): AddUserError {
  const kind = errorKind(error)
  if (kind === "email-exists") return "email-exists"
  if (kind === "unavailable") return "create-failed"
  if (error?.code === "VALIDATION_FAILED" && "issues" in error) {
    const issue = error.issues[0]
    if (issue?.path[0] === "name") return "name-required"
    if (issue?.path[0] === "email") return issue.code === "validation.required" ? "email-required" : "email-invalid"
  }
  return "unknown"
}

export async function addUser(_state: AddUserState, formData: FormData): Promise<AddUserState> {
  const name = formValue(formData, "name")?.trim() ?? ""
  const email = formValue(formData, "email")?.trim().toLowerCase() ?? ""
  try {
    const { data, error } = await inviteUser({ client, body: { name, email } })
    if (!data) return { status: "error", kind: invitationError(error) }
    return { status: data.delivery === "sent" ? "success" : "email-failed", email }
  } catch {
    return { status: "error", kind: "unknown" }
  }
}

export async function findExistingUserEmails(emails: string[]) {
  return (await read(lookupEmails({ client, body: { emails } }))).emails
}

export type ImportUsersState =
  | { status: "idle" }
  | { status: "error" }
  | (Omit<UserImportResult, "failed"> & {
      status: "success"
      failed: Array<{ row: number; error: "email-exists" | "create-failed" }>
    })

export async function importUsers(users: ImportUserRow[]): Promise<ImportUsersState> {
  try {
    const data = await read(inviteRows({ client, body: { users } }))
    return {
      ...data,
      status: "success",
      failed: data.failed.map(({ row, error }) => ({
        row,
        error: error === "EMAIL_EXISTS" ? "email-exists" : "create-failed"
      }))
    }
  } catch {
    return { status: "error" }
  }
}
