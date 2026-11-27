import { afterAll, describe, expect, test } from "bun:test"
import { createTestDatabase } from "@test/database"
import { createDb } from "./client"

const database = await createTestDatabase()

/** Runs a module script in a fresh process that has no application configuration at all. */
async function runWithoutEnv(script: string) {
  // `react-server` turns the `server-only` guard into an empty module.
  const child = Bun.spawn([process.execPath, "--no-env-file", "--conditions=react-server", "-e", script], {
    cwd: new URL("../../..", import.meta.url).pathname,
    env: { PATH: process.env.PATH ?? "" },
    stdout: "pipe",
    stderr: "pipe"
  })
  const [stdout, stderr, code] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited
  ])
  return { stdout: stdout.trim(), stderr, code }
}

describe("database client", () => {
  test("importing the database modules reads no configuration", async () => {
    const result = await runWithoutEnv(`
      await import("@/core/db")
      await import("@/core/config/env")
      await import("@/features/events/events")
      console.log("imported")
    `)

    expect(result).toMatchObject({ stdout: "imported", code: 0 })
  })

  describe.skipIf(!database)("against PostgreSQL", () => {
    const { url, drop } = database ?? { url: "", drop: async () => {} }
    const name = url ? new URL(url).pathname.slice(1) : ""

    test("createDb connects to the database it is given", async () => {
      const db = createDb(url)
      try {
        const { rows } = await db.$client.query("select current_database() as name")
        expect(rows).toEqual([{ name }])
      } finally {
        await db.$client.end()
      }
    })

    test("the default client takes its configuration from the first use, not the import", async () => {
      const result = await runWithoutEnv(`
        const { db } = await import("@/core/db")
        const { sql } = await import("drizzle-orm")
        process.env.POSTGRES_URL = ${JSON.stringify(url)}
        process.env.BETTER_AUTH_SECRET = "test"
        process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY = "test"
        process.env.VAPID_PRIVATE_KEY = "test"
        const { rows } = await db.execute(sql\`select current_database() as name\`)
        const inTransaction = await db.transaction(async (tx) => (await tx.execute(sql\`select 1 as one\`)).rows)
        console.log(rows[0].name, inTransaction[0].one, typeof db.query.user.findFirst)
        await db.$client.end()
      `)

      expect(result).toMatchObject({ stdout: `${name} 1 function`, code: 0 })
    })

    afterAll(drop)
  })
})
