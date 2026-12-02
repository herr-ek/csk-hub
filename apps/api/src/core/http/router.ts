import { logger } from "@csk-hub/shared/core/logging"
import { OpenAPIHono } from "@hono/zod-openapi"
import type { Context } from "hono"
import { HTTPException } from "hono/http-exception"
import { AuthorizationDeniedError } from "@/core/authz/authorization"
import { apiError, forbidden, internalError, notFound, unauthenticated, validationFailure, zodIssues } from "./errors"
import type { ApiEnv } from "./request-context"

/**
 * A router for a group of operations. Each `http/` file declares its `createRoute` constants and
 * exports one chained router, `createRouter().openapi(route, handler)…`; the feature's
 * `http/index.ts` combines them with `.route("/", router)`. Invalid input is answered with
 * `VALIDATION_FAILED` before the handler runs.
 *
 * A feature whose middleware hands its handlers more context names it in `Env`, which extends
 * `ApiEnv`.
 */
export function createRouter<Env extends ApiEnv = ApiEnv>() {
  return new OpenAPIHono<Env>({
    defaultHook: (result, c) => {
      if (result.success) return
      return validationFailure(c, zodIssues(result.error))
    }
  })
}

/**
 * Maps thrown errors to stable codes. Authorization denials disclose neither resource existence
 * nor actor details: no actor is 401, anything else 403. Features map denials to 404 themselves
 * where existence must stay hidden.
 */
export function handleApiError(error: Error, c: Context) {
  if (error instanceof AuthorizationDeniedError) {
    return error.actor ? forbidden(c) : unauthenticated(c)
  }
  if (error instanceof HTTPException) {
    switch (error.status) {
      case 400:
        return validationFailure(c, [])
      case 401:
        return unauthenticated(c)
      case 403:
        return forbidden(c)
      case 404:
        return notFound(c)
      case 413:
        return apiError(c, 413, "PAYLOAD_TOO_LARGE")
    }
  }
  logger.error("api.unhandled_error", { path: c.req.path, error: error.message })
  return internalError(c)
}
