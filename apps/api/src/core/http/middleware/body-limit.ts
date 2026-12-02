import { bodyLimit } from "hono/body-limit"
import { apiError } from "../errors"

/** Next's default limit on a Server Action's body, which these requests replaced. */
export const MAX_REQUEST_BODY_BYTES = 1024 * 1024

/** Answers `PAYLOAD_TOO_LARGE` for a body over `MAX_REQUEST_BODY_BYTES`. */
export const limitBody = bodyLimit({
  maxSize: MAX_REQUEST_BODY_BYTES,
  onError: (c) => apiError(c, 413, "PAYLOAD_TOO_LARGE")
})
