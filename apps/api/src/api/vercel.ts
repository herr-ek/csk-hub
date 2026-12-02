// The Vercel Function's API, bundled by `vercel-build`; the Docker stack runs the standalone server.
import { waitUntil } from "@vercel/functions"
import { getEnv } from "@/core/config/env"
import { createRequestDelivery } from "@/core/realtime/request-delivery"
import { createApi } from "./app"
import { createHost } from "./host"

const env = getEnv()

const { host } = createHost(env, {
  // Vercel-only: a preview answers on its deployment and branch hostnames, so writes must come
  // from the host the request was sent to. Better Auth allows exactly those two hosts.
  publicOrigin: env.ENVIRONMENT === "preview" ? undefined : new URL(env.BETTER_AUTH_URL).origin,
  // Vercel-only: there is no long-running process for a worker, so each write keeps a bounded
  // delivery run alive past its response with waitUntil(). Best effort: pending work waits for
  // the next write.
  startDelivery: (database, policy) => ({ wake: createRequestDelivery(database, policy, waitUntil) })
})

/** Vercel invokes this app's fetch handler per request, in whichever instance it picks. */
export const api = createApi(host)
