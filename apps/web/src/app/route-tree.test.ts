import { expect, test } from "bun:test"
import { open, stat } from "node:fs/promises"
import { join } from "node:path"
import { Generator, getConfig } from "@tanstack/router-generator"

// Keep the direct router-generator pin at the version used by router-plugin so the test and build agree.
const root = join(import.meta.dir, "../..")

/**
 * The route tree is generated from `routes/` by the Vite plugin and committed, as the API client
 * is. Run `bun run --cwd apps/web routes` (`typecheck` runs it too) after changing a route file.
 */
test("the committed route tree matches the route files", async () => {
  const writes: string[] = []
  const generator = new Generator({
    config: getConfig({ disableLogging: true }, root),
    root,
    // Reads the files as they are; records what the generator would write instead of writing it.
    fs: {
      stat: async (path) => {
        const { mtimeMs, mode, uid, gid } = await stat(path, { bigint: true })
        return { mtimeMs, mode: Number(mode), uid: Number(uid), gid: Number(gid) }
      },
      readFile: async (path) => {
        const file = await open(path, "r").catch((error) => {
          if (error.code === "ENOENT") return null
          throw error
        })
        if (!file) return "file-not-existing"
        try {
          return { stat: await file.stat({ bigint: true }), fileContent: (await file.readFile()).toString() }
        } finally {
          await file.close()
        }
      },
      writeFile: async (path) => {
        writes.push(path)
      },
      rename: async (_from, to) => {
        writes.push(to)
      },
      chmod: async () => {},
      chown: async () => {}
    }
  })

  await generator.run()

  expect(writes.map((path) => path.slice(root.length + 1))).toEqual([])
})
