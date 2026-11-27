// Vercel-only: bundled into apps/api/dist/vercel.mjs for api/index.mjs; the Docker stack runs server.ts.
import { waitUntil } from "@vercel/functions"
import { createConfiguredAuth } from "@/core/auth"
import { env } from "@/core/config/env"
import { db } from "@/core/db"
import { createApiDependencies } from "@/core/http"
import { createRequestDelivery } from "@/core/realtime/request-delivery"
import { conversationActivityPolicy } from "@/features/messaging/activity"
import { createApi } from "./app"

/** Vercel invokes this app's fetch handler per request, in whichever instance it picks. */
export const api = createApi(
  createApiDependencies({
    auth: createConfiguredAuth(db),
    database: db,
    secret: env.BETTER_AUTH_SECRET,
    // Vercel-only: a preview answers on its deployment and branch hostnames, so writes must come
    // from the host the request was sent to. Better Auth allows exactly those two hosts.
    publicOrigin: env.ENVIRONMENT === "preview" ? undefined : new URL(env.BETTER_AUTH_URL).origin,
    // Vercel-only: there is no long-running process for a worker, so each write keeps a bounded
    // delivery run alive past its response with waitUntil(). Best effort: pending work waits for
    // the next write.
    scheduleDelivery: createRequestDelivery(conversationActivityPolicy, waitUntil)
  })
)
