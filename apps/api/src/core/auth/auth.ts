import { env, isProduction } from "@/core/config/env"
import { lazy } from "@/core/config/lazy"
import { type Database, db } from "@/core/db"
import { getBaseURL } from "./base-url"
import { createAuth } from "./create-auth"

/** Better Auth configured from the application environment, as the API process and scripts run it. */
export function createConfiguredAuth(database: Database = db) {
  return createAuth({
    database,
    baseURL: getBaseURL(env),
    production: isProduction(),
    allowLocalCallbacks: env.ENVIRONMENT === "development" && process.env.NODE_ENV !== "production"
  })
}

/** The configured instance for scripts and Better Auth's CLI, created on first use. */
export const auth = lazy(() => createConfiguredAuth())
