import { env } from "@/core/config/env"
import { lazy } from "@/core/config/lazy"
import { createDb } from "./client"

/** The application's client for `POSTGRES_URL`, created on first use. */
export const db = lazy(() => createDb(env.POSTGRES_URL))

/** A transaction handed to `db.transaction`'s callback. */
export type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0]

/** The client or an open transaction. Data-access functions take this as their first argument. */
export type Database = typeof db | Transaction
