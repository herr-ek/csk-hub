import { env } from "@/core/config/env"
import { lazy } from "@/core/config/lazy"
import { createDb } from "./client"

/** The application's client for `POSTGRES_URL`, created on first use. */
export const db = lazy(() => createDb(env.POSTGRES_URL))

export type Database = typeof db | Parameters<Parameters<typeof db.transaction>[0]>[0]
