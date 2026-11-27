import { fileURLToPath } from "node:url"
import { migrate } from "drizzle-orm/node-postgres/migrator"
import type { Db } from "./client"

/** The SQL migrations as they sit beside this module in a checkout (`apps/api/drizzle`). */
export const SOURCE_MIGRATIONS_FOLDER = fileURLToPath(new URL("../../../drizzle", import.meta.url))

/**
 * Applies every pending migration in `migrationsFolder` with drizzle-orm's migrator.
 *
 * The one migration runner: the database CLI, in a checkout and in the release image, and the
 * disposable test databases all call it, so a migration that passes the tests applies the same
 * way everywhere. drizzle-kit is kept for `generate`, `check` and Studio only.
 */
export async function migrateDatabase(
  database: Db,
  { migrationsFolder = SOURCE_MIGRATIONS_FOLDER }: { migrationsFolder?: string } = {}
) {
  await migrate(database, { migrationsFolder })
}
