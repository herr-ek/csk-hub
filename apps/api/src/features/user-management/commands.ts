import { logger } from "@csk-hub/shared/core/logging"
import { ROUTES } from "@csk-hub/shared/core/navigation/site"
import type { UserCommandViolation } from "@csk-hub/shared/features/user-management/violations"
import { getErrorCode, getErrorName, getErrorStatus } from "@csk-hub/shared/shared/errors"
import { type AccessRole, ADMIN_ROLE, hasAdminRole, USER_ROLE } from "@csk-hub/shared/shared/roles"
import { and, eq, exists, isNotNull, isNull, or } from "drizzle-orm"
import type { Database } from "@/core/db"
import { account, user } from "@/core/db/schema/auth"
import type { AuthApi } from "@/core/http"

/**
 * Who runs a User administration command and how. The caller has already established
 * `user.administer`; Better Auth's admin operations check the session in `headers` again.
 */
export type UserAdministration = {
  database: Database
  authApi: AuthApi
  headers: Headers
  actorId: string
}

/** `unavailable` when Better Auth could not make the change. */
export type UserCommandFailure = UserCommandViolation | "user-not-found" | "unavailable"

export type UserCommandResult = { ok: true } | { ok: false; error: UserCommandFailure }

function refuse(error: UserCommandFailure): UserCommandResult {
  return { ok: false, error }
}

async function getUser(database: Database, userId: string) {
  const [targetUser] = await database
    .select({
      id: user.id,
      banned: user.banned,
      email: user.email,
      name: user.name,
      role: user.role,
      hasPassword: exists(
        database
          .select({ id: account.id })
          .from(account)
          .where(and(eq(account.userId, user.id), eq(account.providerId, "credential"), isNotNull(account.password)))
      )
    })
    .from(user)
    .where(eq(user.id, userId))
    .limit(1)
  return targetUser
}

async function isLastAdmin(database: Database, targetUser: { role: string | null }, activeOnly = false) {
  if (!hasAdminRole(targetUser.role)) return false

  const candidates = await database
    .select({ role: user.role })
    .from(user)
    .where(activeOnly ? or(eq(user.banned, false), isNull(user.banned)) : undefined)

  return candidates.filter((candidate) => hasAdminRole(candidate.role)).length <= 1
}

async function run(action: string, operation: () => Promise<unknown>): Promise<UserCommandResult> {
  try {
    await operation()
    return { ok: true }
  } catch (error) {
    logger.error(`admin.users.${action}-failed`, {
      errorCode: getErrorCode(error),
      errorName: getErrorName(error),
      status: getErrorStatus(error)
    })
    return refuse("unavailable")
  }
}

export async function activateUserCommand(context: UserAdministration, userId: string) {
  const target = await getUser(context.database, userId)
  if (!target) return refuse("user-not-found")
  if (!target.banned) return refuse("already-active")
  return run("activate", () => context.authApi.unbanUser({ headers: context.headers, body: { userId: target.id } }))
}

export async function deactivateUserCommand(context: UserAdministration, userId: string) {
  const target = await getUser(context.database, userId)
  if (!target) return refuse("user-not-found")
  if (target.id === context.actorId) return refuse("cannot-change-self")
  if (target.banned) return refuse("already-inactive")
  if (await isLastAdmin(context.database, target, true)) return refuse("last-admin")
  return run("deactivate", () =>
    context.authApi.banUser({
      headers: context.headers,
      body: { userId: target.id, banReason: "Deactivated by an admin" }
    })
  )
}

export async function eraseUserCommand(context: UserAdministration, userId: string, confirmation: string | undefined) {
  const target = await getUser(context.database, userId)
  if (!target) return refuse("user-not-found")
  if (target.id === context.actorId) return refuse("cannot-change-self")
  if (!target.banned) return refuse("deactivate-first")
  if (await isLastAdmin(context.database, target)) return refuse("last-admin")
  if (confirmation !== `delete ${target.name}`) return refuse("confirmation-mismatch")
  return run("erase", () => context.authApi.removeUser({ headers: context.headers, body: { userId: target.id } }))
}

export async function resendInvitationCommand(context: UserAdministration, userId: string) {
  const target = await getUser(context.database, userId)
  if (!target) return refuse("user-not-found")
  if (target.hasPassword) return refuse("already-activated")
  return run("resend-invitation", () =>
    context.authApi.signInMagicLink({
      headers: context.headers,
      body: {
        email: target.email,
        name: target.name,
        callbackURL: ROUTES.activate,
        errorCallbackURL: ROUTES.activationFailed
      }
    })
  )
}

export async function changeUserRoleCommand(context: UserAdministration, userId: string, requested: AccessRole[]) {
  const target = await getUser(context.database, userId)
  if (!target) return refuse("user-not-found")
  if (target.id === context.actorId) return refuse("cannot-change-self")

  const roles: AccessRole[] = requested.includes(ADMIN_ROLE) ? [USER_ROLE, ADMIN_ROLE] : [USER_ROLE]
  if (!roles.includes(ADMIN_ROLE) && (await isLastAdmin(context.database, target, true))) return refuse("last-admin")
  return run("change-role", () =>
    context.authApi.setRole({ headers: context.headers, body: { userId: target.id, role: roles } })
  )
}
