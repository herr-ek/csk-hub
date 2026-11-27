import { z } from "@hono/zod-openapi"
import type { Context } from "hono"
import { errorResponses } from "./errors"

/** Documents a JSON response for `createRoute({ responses })`. */
export function jsonResponse<T extends z.ZodType>(description: string, schema: T) {
  return { description, content: { "application/json": { schema } } }
}

/** Documents a required JSON request body for `createRoute({ request })`. */
export function jsonBody<T extends z.ZodType>(schema: T) {
  return { body: { required: true, content: { "application/json": { schema } } } }
}

/**
 * Documents a command that answers 204 when it succeeds, with the shared validation,
 * authentication and permission failures. Spread a `domainErrorResponse` beside it for the
 * command's own refusals.
 */
export function commandResponses(description: string) {
  return {
    204: { description },
    400: errorResponses[400],
    401: errorResponses[401],
    403: errorResponses[403]
  }
}

/** Answers a successful command that has nothing to return. */
export function commandDone(c: Context) {
  return c.body(null, 204)
}

/** An instant as an RFC 3339 UTC string, e.g. `2026-05-01T18:00:00.000Z`. The default for times. */
export function instant() {
  return z.string().openapi({ format: "date-time" })
}

/** An instant as Unix milliseconds, only where an installed client already expects numbers. */
export function unixMillis() {
  return z.number().int().openapi({ description: "Unix milliseconds." })
}

const MAX_PAGE_SIZE = 100

/** `?cursor=&limit=` for a collection that can grow. The cursor is opaque to clients. */
export const CursorQuerySchema = z.object({
  cursor: z.string().min(1).optional().openapi({ description: "The `nextCursor` of the previous page." }),
  limit: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).default(50)
})

/** One page of a cursor-paginated collection. `nextCursor` is null on the last page. */
export function cursorPage<T extends z.ZodType>(name: string, item: T) {
  return z
    .object({
      items: z.array(item),
      nextCursor: z.string().nullable().openapi({ description: "Pass as `cursor` for the next page; null at the end." })
    })
    .openapi(name)
}
