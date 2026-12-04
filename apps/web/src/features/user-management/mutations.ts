import {
  activateUser,
  changeUserRoles,
  deactivateUser,
  eraseUser,
  type InviteUserError,
  importUsers as inviteRows,
  inviteUser,
  resendInvitation,
  type UserImportResult
} from "@csk-hub/api-client"
import type { ImportUserRow } from "@csk-hub/shared/features/user-management/import/schemas"
import { USER_COMMAND_VIOLATIONS, type UserCommandViolation } from "@csk-hub/shared/features/user-management/violations"
import { accessRoleNames } from "@csk-hub/shared/shared/roles"
import { type MutationFunctionContext, mutationOptions } from "@tanstack/react-query"
import { command } from "@/core/api-client/command"
import { formValue, formValues } from "@/core/api-client/form"
import { type ApiResult, errorKind, read } from "@/core/api-client/result"
import { membersQueryKey } from "@/features/members/queries"
import { CommandError } from "@/shared/forms/command-state"
import { usersQuery } from "./queries"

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
      return activateUser({ path })
    case "deactivate":
      return deactivateUser({ path })
    case "delete":
      return eraseUser({ path, body: { confirmation: formValue(formData, "confirmation") } })
    case "invite":
      return resendInvitation({ path })
    case "role": {
      const selected = formValues(formData, "roles")
      return changeUserRoles({
        path,
        body: { roles: accessRoleNames.filter((role) => selected.includes(role)) }
      })
    }
  }
}

/**
 * Refreshes the user list and the member reads that show who is active, once a change succeeded.
 * Not awaited: the dialog reports its success before the refreshed reads re-render the page.
 */
function refreshUsers(_data: unknown, _input: unknown, _context: unknown, { client }: MutationFunctionContext) {
  void client.invalidateQueries({ queryKey: usersQuery.queryKey })
  void client.invalidateQueries({ queryKey: membersQueryKey })
}

type MemberActionError =
  | (typeof refusalLabels)[keyof typeof refusalLabels]
  | (typeof selfRefusals)[keyof typeof selfRefusals]
  | (typeof lastAdminRefusals)[keyof typeof lastAdminRefusals]

/** An Admin's change to one user, failing with the label its toast translates. */
export const userActionMutation = mutationOptions<
  unknown,
  CommandError<MemberActionError>,
  { action: UserAction; userId: string; formData: FormData }
>({
  mutationFn: async ({ action, userId, formData }) => {
    try {
      return await command(send(action, userId, formData), { kinds: commandFailures })
    } catch (error) {
      const kind = (error as CommandError<(typeof commandFailures)[number] | "invalid-input" | "unexpected">).kind
      const guarded = action === "deactivate" || action === "delete" || action === "role"
      if (kind === "cannot-change-self") throw new CommandError(guarded ? selfRefusals[action] : "unavailable")
      if (kind === "last-admin") throw new CommandError(guarded ? lastAdminRefusals[action] : "unavailable")
      throw new CommandError(refusalLabels[kind])
    }
  },
  onSuccess: refreshUsers
})

type AddUserError = "name-required" | "email-required" | "email-invalid" | "email-exists" | "create-failed" | "unknown"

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

/** Invites a new user; resolves to whether the invitation email went out. */
export const addUserMutation = mutationOptions<
  { delivery: "sent" | "email-failed"; email: string },
  CommandError<AddUserError>,
  FormData
>({
  mutationFn: async (formData) => {
    const name = formValue(formData, "name")?.trim() ?? ""
    const email = formValue(formData, "email")?.trim().toLowerCase() ?? ""
    let result: Awaited<ReturnType<typeof inviteUser>>
    try {
      result = await inviteUser({ body: { name, email } })
    } catch {
      throw new CommandError("unknown")
    }
    if (!result.data) throw new CommandError(invitationError(result.error))
    return { delivery: result.data.delivery, email }
  },
  onSuccess: refreshUsers
})

export type ImportReport = Omit<UserImportResult, "failed"> & {
  failed: Array<{ row: number; error: "email-exists" | "create-failed" }>
}

/** Invites every ready row of a CSV import; resolves to what became of each row. */
export const importUsersMutation = mutationOptions<ImportReport, Error, ImportUserRow[]>({
  mutationFn: async (users) => {
    const data = await read(inviteRows({ body: { users } }))
    return {
      ...data,
      failed: data.failed.map(({ row, error }) => ({
        row,
        error: error === "EMAIL_EXISTS" ? ("email-exists" as const) : ("create-failed" as const)
      }))
    }
  },
  onSuccess: refreshUsers
})
