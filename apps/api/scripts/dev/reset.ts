import { confirm, isCancel } from "@clack/prompts"
import { sql } from "drizzle-orm"
import { type DatabaseTarget, databaseAt, localOnlyRefusal } from "@/cli/database"
import { migrationsFolder } from "@/cli/migrations-folder"
import { createDb } from "@/core/db/client"
import { migrateDatabase } from "@/core/db/migrate"
import { bootstrapOrgStructure } from "@/features/org-structure/defaults"

/**
 * Seeds stay with the seed commands, so a reset never fabricates users on its own. Local-only by
 * refusal, like seeding: there is no circumstance in which "erase production?" should be answerable
 * with yes. Returns the exit code rather than exiting, so the interactive menu can stay open.
 */
export async function resetLocalDatabase(
  database: DatabaseTarget,
  { skipConfirmation }: { skipConfirmation: boolean }
): Promise<number> {
  // Judged again from the URL itself, which is all that decides what gets erased.
  const refusal = localOnlyRefusal("reset", databaseAt(database.url))
  if (refusal) {
    console.error(refusal)
    return 1
  }

  if (!(await confirmReset(database, { skip: skipConfirmation }))) return 1

  const client = createDb(database.url)
  try {
    // Dropping the schemas rather than the database needs no CREATEDB privilege, and takes the
    // migration ledger (schema "drizzle") with it so every migration runs again.
    await client.execute(sql`DROP SCHEMA IF EXISTS "drizzle" CASCADE`)
    await client.execute(sql`DROP SCHEMA IF EXISTS "public" CASCADE`)
    await client.execute(sql`CREATE SCHEMA "public"`)
    console.log(`Emptied ${database.host}.`)

    await migrateDatabase(client, { migrationsFolder: migrationsFolder() })
    await bootstrapOrgStructure(client)
  } finally {
    await client.$client.end().catch(() => {})
  }

  console.log("Migrated and created the default org structure. Seed it with: bun run ops seed-demo")
  return 0
}

/** Without a terminal, refuse. */
async function confirmReset(database: DatabaseTarget, { skip }: { skip: boolean }): Promise<boolean> {
  if (skip) return true

  if (!process.stdin.isTTY) {
    console.error(`✖ Resetting ${database.host} needs confirmation, but there is no terminal to ask.`)
    console.error("  Pass --yes to proceed unattended.")
    return false
  }

  const answer = await confirm({
    message: `Erase everything in ${database.host} and migrate it from scratch?`,
    initialValue: false
  })
  if (isCancel(answer) || !answer) {
    console.error("Aborted.")
    return false
  }
  return true
}
