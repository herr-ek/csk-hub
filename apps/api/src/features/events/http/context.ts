import type { EventResult } from "@csk-hub/shared/features/events/model"
import type { Context } from "hono"
import { createAuthorization } from "@/core/authz/authorization"
import { type ApiEnv, domainError } from "@/core/http"
import type { EventsAccess, getEventManagementCapabilities } from "../access"

/**
 * The request's validated actor, and Events access that resolves the actor afresh inside each
 * transaction, as the module's protected reads and commands expect.
 */
export async function caller(c: Context<ApiEnv>) {
  const { authorization } = await c.var.resolveRequest()
  const actor = authorization.requirePermission({ action: "app.access" })
  const access: EventsAccess = {
    database: c.var.services.database,
    authorize: createAuthorization({
      database: c.var.services.database,
      readSession: async () => ({ user: { id: actor.userId } })
    }).forCurrentRequest
  }
  return { authorization, actor, access }
}

/** The caller must hold `event.administer` before anything is read or written. */
export async function administrator(c: Context<ApiEnv>) {
  const { authorization, access } = await caller(c)
  authorization.requirePermission({ action: "event.administer" })
  return access
}

/** A refused command's 409, or 204 after waking delivery for the change it committed. */
export function eventChanged(c: Context<ApiEnv>, result: EventResult<unknown>) {
  if (!result.success) return domainError(c, result.error)
  c.var.services.scheduleDelivery()
  return c.body(null, 204)
}

/** A refused command's 409, or null when it succeeded. */
export function refused(c: Context, result: EventResult<unknown>) {
  return result.success ? null : domainError(c, result.error)
}

export function iso(date: Date) {
  return date.toISOString()
}

export function permissionsOf(capabilities: Awaited<ReturnType<typeof getEventManagementCapabilities>>) {
  return {
    create: capabilities.canCreate,
    administer: capabilities.canAdminister,
    scheduleRehearsals: capabilities.canScheduleRehearsals
  }
}
