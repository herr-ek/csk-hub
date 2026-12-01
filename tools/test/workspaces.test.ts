import { expect, test } from "bun:test"
import { resolve } from "node:path"

for (const workspace of ["packages/shared", "apps/api", "apps/web"]) {
  test(`${workspace} suite`, async () => {
    const child = Bun.spawn([process.execPath, "run", "test", "--dots"], {
      cwd: resolve(import.meta.dir, "../..", workspace),
      stdio: ["inherit", "inherit", "inherit"]
    })
    expect(await child.exited).toBe(0)
  }, 300_000)
}
