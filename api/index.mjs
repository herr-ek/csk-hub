// Vercel-only: the Function for /api/* and /.well-known/* (see vercel.json); the Docker stack runs apps/api/src/api/server.ts.
// The bundle it imports is produced by the root `vercel-build` script.
import { api } from "../apps/api/dist/vercel.mjs"

export default { fetch: api.fetch }
