import { validationMessageIds } from "@csk-hub/shared/shared/schemas"
import { z } from "@hono/zod-openapi"
import type { Context } from "hono"
import type { ContentfulStatusCode } from "hono/utils/http-status"

/**
 * Stable, machine-readable failure codes. Clients branch and translate on `code`; messages are
 * never part of the contract. Add codes freely; never rename or repurpose one.
 */
export const apiErrorCodes = [
  "UNAUTHENTICATED",
  "FORBIDDEN",
  "NOT_FOUND",
  "VALIDATION_FAILED",
  "PAYLOAD_TOO_LARGE",
  "INTERNAL"
] as const

export type ApiErrorCode = (typeof apiErrorCodes)[number]

export const ApiErrorSchema = z
  .object({
    code: z.enum(apiErrorCodes).openapi({ description: "Stable error code. Clients must tolerate unknown codes." })
  })
  .openapi("ApiError")

export const ValidationErrorSchema = z
  .object({
    code: z.literal("VALIDATION_FAILED"),
    issues: z.array(
      z.object({
        path: z.array(z.union([z.string(), z.number()])),
        code: z.string().openapi({ description: "Zod issue code or a validation message ID." })
      })
    )
  })
  .openapi("ValidationError")

export type ValidationIssue = z.infer<typeof ValidationErrorSchema>["issues"][number]

const messageIds = new Set<string>(Object.values(validationMessageIds))

/**
 * A Zod error's issues as the contract names them: the validation message ID a shared schema
 * gives, otherwise Zod's issue code. `path` prefixes each issue's path.
 */
export function zodIssues(error: z.ZodError, path: (string | number)[] = []): ValidationIssue[] {
  return error.issues.map((issue) => ({
    path: [...path, ...issue.path.filter((segment) => typeof segment !== "symbol")],
    code: messageIds.has(issue.message) ? issue.message : issue.code
  }))
}

/** The one 400 for input that failed validation. */
export function validationFailure(c: Context, issues: ValidationIssue[]) {
  return c.json({ code: "VALIDATION_FAILED" as const, issues }, 400)
}

function errorResponse(description: string) {
  return { description, content: { "application/json": { schema: ApiErrorSchema } } }
}

/**
 * Shared failure documentation for `createRoute({ responses })`, so every route describes its
 * failures with the same shapes: `responses: { 200: ..., 401: errorResponses[401] }`.
 */
export const errorResponses = {
  400: {
    description: "The request failed validation.",
    content: { "application/json": { schema: ValidationErrorSchema } }
  },
  401: errorResponse("No active signed-in User."),
  403: errorResponse("The current User may not perform this operation."),
  404: errorResponse("The resource does not exist or is not visible to the current User."),
  500: errorResponse("The operation failed on the server.")
}

/**
 * Answers with a stable error code; messages never cross the API boundary. The status and code
 * keep their literal types, so a typed route handler can return the result. Use it for feature
 * codes; the shared codes have their own helpers below.
 */
export function apiError<Status extends ContentfulStatusCode, Code extends string>(
  c: Context,
  status: Status,
  code: Code
) {
  return c.json({ code }, status)
}

/** 401: the request has no active signed-in User. */
export function unauthenticated(c: Context) {
  return apiError(c, 401, "UNAUTHENTICATED")
}

/** 403: the current User may not perform this operation. */
export function forbidden(c: Context) {
  return apiError(c, 403, "FORBIDDEN")
}

/** 404: the resource does not exist, or its existence is private to the current User. */
export function notFound(c: Context) {
  return apiError(c, 404, "NOT_FOUND")
}

/** 500: the operation failed on the server. */
export function internalError(c: Context) {
  return apiError(c, 500, "INTERNAL")
}

/**
 * A feature's kebab-case failure kind as its wire code: `group-name-taken` travels as
 * `GROUP_NAME_TAKEN`. Web clients map the code back to the kind to translate it.
 */
export function domainErrorCode<Kind extends string>(kind: Kind) {
  return kind.toUpperCase().replaceAll("-", "_") as Uppercase<Kind>
}

/**
 * Documents the 409 a command answers when one of its domain rules refuses it. `kinds` lists
 * every failure kind the route can return.
 */
export function domainErrorResponse(name: string, kinds: readonly [string, ...string[]]) {
  const codes = kinds.map(domainErrorCode) as [string, ...string[]]
  return {
    description: "A domain rule refused the operation.",
    content: { "application/json": { schema: z.object({ code: z.enum(codes) }).openapi(name) } }
  }
}

/**
 * The one mapping from a domain failure to HTTP: 409 with the kind's code. Authorization denials
 * are not domain failures; they go through `apiErrorHandler`.
 */
export function domainError(c: Context, kind: string) {
  return c.json({ code: domainErrorCode(kind) }, 409)
}
