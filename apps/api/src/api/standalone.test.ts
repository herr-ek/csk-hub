import { describe, expect, test } from "bun:test"

const serverEntry = new URL("server.ts", import.meta.url).pathname

describe("standalone API", () => {
  test("bundles without Next.js", async () => {
    const build = await Bun.build({
      entrypoints: [serverEntry],
      target: "bun",
      external: ["pg-native"],
      metafile: true
    })
    const inputs = Object.keys(build.metafile?.inputs ?? {})

    expect(inputs.length).toBeGreaterThan(0)
    expect(inputs.filter((input) => /node_modules\/(next|server-only)\//.test(input))).toEqual([])
  }, 60_000)

  test("serves HTTP from its own process and stops on SIGTERM", async () => {
    const server = Bun.spawn([process.execPath, "--no-env-file", serverEntry], {
      cwd: new URL("../..", import.meta.url).pathname,
      env: {
        PATH: process.env.PATH ?? "",
        PORT: "0",
        // Nothing here connects: the requests below need neither the database nor a session.
        POSTGRES_URL: "postgresql://standalone@localhost:1/unused",
        BETTER_AUTH_URL: "http://hub.test",
        BETTER_AUTH_SECRET: "standalone-test-secret-0123456789abcdef",
        VAPID_PUBLIC_KEY: "unused",
        VAPID_PRIVATE_KEY: "unused"
      },
      stdout: "pipe",
      stderr: "pipe"
    })
    try {
      const reader = server.stdout.getReader()
      const { value } = await reader.read()
      reader.releaseLock()
      const started = JSON.parse(new TextDecoder().decode(value).split("\n")[0] ?? "")
      expect(started).toMatchObject({ event: "api.started" })
      const base = `http://127.0.0.1:${started.context.port}`

      const unknown = await fetch(`${base}/api/v1/does-not-exist`)
      expect(unknown.status).toBe(404)
      expect(await unknown.json()).toEqual({ code: "NOT_FOUND" })
      const metadata = await fetch(`${base}/.well-known/oauth-authorization-server/api/auth`)
      expect(await metadata.json()).toMatchObject({ issuer: "http://hub.test/api/auth" })
    } finally {
      server.kill("SIGTERM")
    }
    expect(await server.exited).toBe(0)
  }, 30_000)
})
