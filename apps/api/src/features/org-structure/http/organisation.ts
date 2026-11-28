import { type OrgStructureResult, shiftDate } from "@csk-hub/shared/core/org-structure"
import { z } from "@hono/zod-openapi"
import type { Context } from "hono"
import { createMiddleware } from "hono/factory"
import { createAuthorization, type RequestAuthorization } from "@/core/authz/authorization"
import type { AuthorizationActor } from "@/core/authz/model"
import { type ApiEnv, commandDone, createRouter, domainError, errorResponses } from "@/core/http"
import type { OrgStructureTransaction } from "../operation"
import { organisationViolations } from "./schemas"

/*
 * What every `/organisation/*` router shares: the Admin guard, the command runner and the inputs
 * and failures their operations have in common.
 */

/** What the `/organisation/*` guard hands each handler: the Admin it let through. */
export type OrganisationEnv = ApiEnv & {
  Variables: ApiEnv["Variables"] & {
    organisation: { actor: AuthorizationActor; authorization: RequestAuthorization }
  }
}

export const userId = z.string().trim().min(1)
export const organisationYear = z.int().min(1000).max(9998)
export const yearQuery = z.object({
  year: z.string().optional().openapi({ description: "Defaults to the current year, as does a year out of reach." })
})

export const readFailures = { 401: errorResponses[401], 403: errorResponses[403] }
export const commandFailures = {
  400: errorResponses[400],
  401: errorResponses[401],
  403: errorResponses[403],
  409: organisationViolations
}

/** A router whose operations all live below `/organisation`, behind `organisationManager`. */
export function createOrganisationRouter() {
  return createRouter<OrganisationEnv>()
}

export type OrganisationRouter = ReturnType<typeof createOrganisationRouter>

/**
 * Admits only those who may manage the organisation, before their input is read, as the Server
 * Actions did. Commands check again inside their transaction.
 */
export const organisationManager = createMiddleware<OrganisationEnv>(async (c, next) => {
  const { authorization } = await c.var.resolveRequest()
  const actor = authorization.requirePermission({ action: "org.manage" })
  c.set("organisation", { actor, authorization })
  await next()
})

export function permissionsOf(c: Context<OrganisationEnv>) {
  return { manage: c.var.organisation.authorization.can({ action: "org.manage" }) }
}

/**
 * Runs one organisation command in a transaction that first re-resolves the Admin, so a demotion
 * racing the request refuses it. A refused command answers its rule's 409.
 */
export async function runCommand(
  c: Context<OrganisationEnv>,
  command: (tx: OrgStructureTransaction) => Promise<OrgStructureResult<unknown>>
) {
  const { database } = c.var
  const { actor } = c.var.organisation
  const authorization = createAuthorization({ database, readSession: async () => ({ user: { id: actor.userId } }) })
  const result = await database.transaction(async (tx) => {
    ;(await authorization.forCurrentRequest(tx)).requirePermission({ action: "org.manage" })
    return command(tx)
  })
  return result.success ? commandDone(c) : domainError(c, result.error)
}

/** Admin forms name the inclusive last day; the module stores the day after as the exclusive end. */
export const dayAfter = (lastDay: string) => shiftDate(lastDay, 1)
