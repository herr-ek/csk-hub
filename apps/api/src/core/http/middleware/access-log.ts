import { logger } from "@csk-hub/shared/core/logging"
import { createMiddleware } from "hono/factory"
import { routePath } from "hono/route"
import type { ApiEnv } from "../request-context"

/**
 * Logs `api.request` once a request is answered: its ID (from `requestId()`, mounted before this),
 * method, the route that answered, status and duration in milliseconds.
 *
 * The route is the registered pattern (`/api/v1/members/:memberId`), never the URL: path values,
 * query strings and bodies can carry tokens, such as a password reset's or an OAuth code.
 * An event stream is not logged, because its duration is the stream's whole life.
 */
export const accessLog = createMiddleware<ApiEnv>(async (c, next) => {
  const start = performance.now()
  await next()
  if (c.res.headers.get("content-type")?.startsWith("text/event-stream")) return
  logger.info("api.request", {
    requestId: c.var.requestId,
    method: c.req.method,
    route: routePath(c),
    status: c.res.status,
    durationMs: Math.round(performance.now() - start)
  })
})
