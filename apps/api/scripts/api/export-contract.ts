/**
 * Writes the API's OpenAPI contract from the route schemas, assembling the API without
 * configuration, a database or a listener. `bun run api:generate` also regenerates the client.
 */
import { writeFile } from "node:fs/promises"
import { fileURLToPath } from "node:url"
import { createApi, getApiContract } from "@/api/app"
import { offlineDependencies } from "@/api/offline"

const output = fileURLToPath(new URL("../../openapi.json", import.meta.url))

await writeFile(output, `${JSON.stringify(getApiContract(createApi(offlineDependencies)), null, 2)}\n`)
console.log(`Wrote ${output}`)
