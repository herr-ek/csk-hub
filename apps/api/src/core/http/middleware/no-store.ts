import { createMiddleware } from "hono/factory"

/** Every operation is personalised by the caller's session, so nothing may be shared-cached. */
export const noStore = createMiddleware(async (c, next) => {
  await next()
  c.header("Cache-Control", "private, no-store")
})
