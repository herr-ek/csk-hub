import { defineConfig } from "@hey-api/openapi-ts"

export default defineConfig({
  input: "../../apps/api/openapi.json",
  output: "../../apps/web/src/core/api-client/generated",
  plugins: ["@hey-api/client-fetch", "@hey-api/typescript", "@hey-api/sdk"]
})
