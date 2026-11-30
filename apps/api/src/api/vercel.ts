// The Vercel Function's API, bundled by `vercel-build`; the Docker stack runs the standalone server.
import { waitUntil } from "@vercel/functions"
import { createConfiguredAuth } from "@/core/auth"
import { getEnv } from "@/core/config/env"
import { createDb } from "@/core/db"
import { createRequestDelivery } from "@/core/realtime/request-delivery"
import { conversationActivityPolicy } from "@/features/messaging/activity"
import { createApi } from "./app"

const env = getEnv()
const db = createDb(env.POSTGRES_URL)

/** Vercel invokes this app's fetch handler per request, in whichever instance it picks. */
export const api = createApi({
  auth: createConfiguredAuth(db),
  database: db,
  // Vercel-only: a preview answers on its deployment and branch hostnames, so writes must come
  // from the host the request was sent to. Better Auth allows exactly those two hosts.
  publicOrigin: env.ENVIRONMENT === "preview" ? undefined : new URL(env.BETTER_AUTH_URL).origin,
  // Vercel-only: there is no long-running process for a worker, so each write keeps a bounded
  // delivery run alive past its response with waitUntil(). Best effort: pending work waits for
  // the next write.
  scheduleDelivery: createRequestDelivery(db, conversationActivityPolicy, waitUntil)
})
