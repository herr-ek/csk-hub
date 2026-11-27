import { defineConfig, devices } from "@playwright/test"
import { E2E_API_PORT, E2E_ORIGIN, E2E_PORT } from "./e2e/fixtures"

const stack = Boolean(process.env.E2E_BASE_URL)

/**
 * Browser journeys against the web app and the API. Run them with `bun run e2e`, never directly:
 * by default they start the API and the Vite dev server on a disposable database; with `--stack`
 * they run against the local Docker Compose stack (`deploy/local-stack.sh`). See `e2e/README.md`.
 */
export default defineConfig({
  testDir: "e2e",
  testMatch: "**/*.e2e.ts",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: "list",
  outputDir: "e2e/.results",
  use: {
    baseURL: E2E_ORIGIN,
    ...devices["Desktop Chrome"],
    // The local stack serves Caddy's own certificate. Chrome also refuses to register a service
    // worker over an untrusted certificate unless told to ignore it.
    ignoreHTTPSErrors: stack,
    launchOptions: stack ? { args: ["--ignore-certificate-errors"] } : {},
    trace: "retain-on-failure"
  },
  webServer: stack
    ? undefined
    : [
        {
          command: "bun src/api/server.ts",
          cwd: "apps/api",
          url: `http://localhost:${E2E_API_PORT}/api/auth/ok`,
          timeout: 60_000,
          reuseExistingServer: false,
          stdout: "ignore",
          stderr: "pipe",
          env: {
            PORT: String(E2E_API_PORT),
            BETTER_AUTH_URL: E2E_ORIGIN,
            ENVIRONMENT: "test",
            EMAIL_MODE: "log"
          }
        },
        {
          command: `bunx vite --port ${E2E_PORT} --strictPort`,
          cwd: "apps/web",
          url: `${E2E_ORIGIN}/login`,
          timeout: 120_000,
          reuseExistingServer: false,
          stdout: "ignore",
          stderr: "pipe",
          env: {
            API_DEV_ORIGIN: `http://localhost:${E2E_API_PORT}`,
            // The push journey stubs the browser's push service, so any decodable key will do.
            VITE_VAPID_PUBLIC_KEY: process.env.VITE_VAPID_PUBLIC_KEY || "AQAB"
          }
        }
      ]
})
