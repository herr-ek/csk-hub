import { existsSync } from "node:fs"
import { join } from "node:path"
import { SOURCE_MIGRATIONS_FOLDER } from "@/core/db/migrate"

/** The release image ships the SQL beside the bundled `cli.js`; a checkout keeps it in `apps/api`. */
export function migrationsFolder(): string {
  if (process.env.MIGRATIONS_FOLDER) return process.env.MIGRATIONS_FOLDER
  const bundled = join(import.meta.dir, "drizzle")
  return existsSync(bundled) ? bundled : SOURCE_MIGRATIONS_FOLDER
}
