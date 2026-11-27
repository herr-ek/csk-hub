/**
 * Fails when the committed contract or generated client differs from a fresh `api:generate`.
 * Run through `bun run api:check` at the repository root, which regenerates both first.
 */
import { $ } from "bun"

const generated = ["apps/api/openapi.json", "apps/web/src/core/api-client/generated"]

$.cwd(new URL("../..", import.meta.url).pathname)
const changes = (await $`git status --porcelain -- ${generated}`.text()).trim()

if (changes) {
  console.error(`The API contract or client is stale:\n${changes}\n`)
  await $`git --no-pager diff -- ${generated}`.nothrow()
  console.error("\nRun `bun run api:generate` and commit the result.")
  process.exit(1)
}
console.log("The API contract and client are up to date.")
