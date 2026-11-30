import { afterAll, describe, expect, test } from "bun:test"
import { createTestDatabase } from "@test/database"
import { createDb } from "./client"

const database = await createTestDatabase()

/** Runs a module script in a fresh process that has no application configuration at all. */
async function runWithoutEnv(script: string) {
  const child = Bun.spawn([process.execPath, "--no-env-file", "-e", script], {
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


    afterAll(drop)
  })
})
