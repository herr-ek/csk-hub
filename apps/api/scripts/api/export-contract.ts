/**
 * Writes the API's OpenAPI contract from the route schemas, assembling the API without
 * configuration, a database or a listener. `bun run api:generate` also regenerates the client.
 */
import { writeFile } from "node:fs/promises"
import { fileURLToPath } from "node:url"
import { createApi, getApiContract } from "@/api/app"

const output = process.argv[2] ?? fileURLToPath(new URL("../../openapi.json", import.meta.url))

await writeFile(output, `${JSON.stringify(getApiContract(createApi()), null, 2)}\n`)
console.log(`Wrote ${output}`)
