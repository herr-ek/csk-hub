import { getEnv, isProduction } from "@/core/config/env"
import type { Database } from "@/core/db"
import type { AuthMailer } from "@/core/email"
import { getBaseURL } from "./base-url"
import { createAuth } from "./create-auth"

/**
 * Better Auth configured from the application environment, as the API process and scripts run it.
 * The caller chooses how its emails are sent: `authMailer` from `@/core/email`, or a replacement.
 */
export function createConfiguredAuth(database: Database, mailer: AuthMailer) {
  const env = getEnv()
  return createAuth({
    database,
    baseURL: getBaseURL(env),
    production: isProduction(),
    allowLocalCallbacks: env.ENVIRONMENT === "development" && process.env.NODE_ENV !== "production",
    mailer
  })
}
