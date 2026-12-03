import { createMiddleware } from "hono/factory"
import { apiError } from "../errors"

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"])

/**
 * Whether `origin` is Hub's: the configured public origin, or without one the host the request
 * was sent to.
 */
export function isHubOrigin(origin: string | undefined, url: string, publicOrigin: string | undefined) {
  if (!origin) return false
  try {
    if (publicOrigin) return new URL(origin).origin === new URL(publicOrigin).origin
    return new URL(origin).host === new URL(url).host
  } catch {
    return false
  }
}

/**
 * Session cookies authenticate the API, so state changes must come from Hub itself: browsers send
 * Origin on unsafe requests, and Hub's own servers set it. Answers `FORBIDDEN` otherwise.
 */
export function requireHubOriginForWrites(publicOrigin: string | undefined) {
  return createMiddleware(async (c, next) => {
    if (!SAFE_METHODS.has(c.req.method) && !isHubOrigin(c.req.header("origin"), c.req.url, publicOrigin)) {
      return apiError(c, 403, "FORBIDDEN")
    }
    await next()
  })
}

/**
 * The same rule for realtime, where a cross-origin page may not open the User's event stream
 * either: any request that sends an Origin must send Hub's. Answers an empty 403.
 */
export function requireHubOriginForStream(publicOrigin: string | undefined) {
  return createMiddleware(async (c, next) => {
    const origin = c.req.header("origin")
    const required = !SAFE_METHODS.has(c.req.method) || origin !== undefined
    if (required && !isHubOrigin(origin, c.req.url, publicOrigin)) return c.body(null, 403)
    await next()
  })
}
