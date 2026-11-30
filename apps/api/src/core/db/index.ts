import type { Db } from "./client"

export { createDb, type Db } from "./client"

/** A transaction handed to `db.transaction`'s callback. */
export type Transaction = Parameters<Parameters<Db["transaction"]>[0]>[0]

/** The client or an open transaction. Data-access functions take this as their first argument. */
export type Database = Db | Transaction
