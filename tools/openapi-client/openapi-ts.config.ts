import { defineConfig } from "@hey-api/openapi-ts"

export default defineConfig({
  input: "../../apps/api/openapi.json",
  output: "../../packages/api-client/src/generated",
  plugins: [{ name: "@hey-api/client-fetch", includeInEntry: true }, "@hey-api/typescript", "@hey-api/sdk"]
})
