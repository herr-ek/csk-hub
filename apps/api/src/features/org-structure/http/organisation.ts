import { type OrgStructureResult, shiftDate } from "@csk-hub/shared/core/org-structure"
import { z } from "@hono/zod-openapi"
import type { Context } from "hono"
import { createMiddleware } from "hono/factory"
import type { Database } from "@/core/db"
import { createRouter, domainError, errorResponses, type MemberEnv } from "@/core/http"

/*
 * What every `/organisation/*` router shares: the Admin guard, the command runner and the inputs
 * and failures their operations have in common.
 */

export const userId = z.string().trim().min(1)
export const organisationYear = z.int().min(1000).max(9998)
export const yearQuery = z.object({
  year: z.string().optional().openapi({ description: "Defaults to the current year, as does a year out of reach." })
})

export const readFailures = { 401: errorResponses[401], 403: errorResponses[403] }

/**
 * A router whose operations live below `/organisation`. `orgStructureRouter` puts them all behind
 * `requireMember` and `organisationManager`, so their routes declare no middleware.
 */
export function createOrganisationRouter() {
  return createRouter<MemberEnv>()
}

/**
 * Admits only those who may manage the organisation, before their input is read. Runs after
 * `requireMember`.
 */
export const organisationManager = createMiddleware<MemberEnv>(async (c, next) => {
  c.var.authorization.requirePermission({ action: "org.manage" })
  await next()
})

export function permissionsOf(c: Context<MemberEnv>) {
  return { manage: c.var.authorization.can({ action: "org.manage" }) }
}

export async function runCommand(
  c: Context<MemberEnv>,
  command: (database: Database) => Promise<OrgStructureResult<unknown>>
) {
  const result = await command(c.var.services.database)
  return result.success ? c.body(null, 204) : domainError(c, result.error)
}

/** Admin forms name the inclusive last day; the module stores the day after as the exclusive end. */
export function dayAfter(lastDay: string) {
  return shiftDate(lastDay, 1)
}
