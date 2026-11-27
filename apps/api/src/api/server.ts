import { logger } from "@csk-hub/shared/core/logging"
import { createConfiguredAuth } from "@/core/auth"
import { env } from "@/core/config/env"
import { db } from "@/core/db"
import { createApiDependencies } from "@/core/http"
import { createApi } from "./app"

/**
 * The standalone API process: Hono on Bun. Configuration is the application's
 * (`core/config/env.ts`) plus `PORT`. `BETTER_AUTH_URL` is the public origin browsers use; Hub's
 * own servers call the API by service name and send that origin.
 */

const api = createApi(
  createApiDependencies({
    auth: createConfiguredAuth(db),
    database: db,
    secret: env.BETTER_AUTH_SECRET,
    publicOrigin: new URL(env.BETTER_AUTH_URL).origin
  })
)

const server = Bun.serve({
  hostname: "0.0.0.0",
  port: Number(process.env.PORT ?? 3101),
  // Seconds without traffic before Bun closes a connection: above the event stream's 15-second
  // keep-alive, so idle streams stay open.
  idleTimeout: 60,
  fetch: api.fetch
})
logger.info("api.started", { port: server.port })

async function stop(signal: string) {
  logger.info("api.stopping", { signal })
  await server.stop()
  await db.$client.end().catch(() => {})
  process.exit(0)
}

process.once("SIGTERM", () => void stop("SIGTERM"))
process.once("SIGINT", () => void stop("SIGINT"))
