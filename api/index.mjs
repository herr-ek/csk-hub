// The Vercel Function for /api/* and /.well-known/*; the Docker stack runs the standalone server.
// The bundle it imports is produced by the root `vercel-build` script.
import { api } from "../apps/api/dist/vercel.mjs"

export default { fetch: api.fetch }
