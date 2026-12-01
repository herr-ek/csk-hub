import { mock } from "bun:test"

process.env.EMAIL_MODE = "log"

// Unit tests can assemble the API without a local .env. Database tests skip non-local URLs.
process.env.POSTGRES_URL ||= "postgresql://test@no-database.invalid/test"
process.env.BETTER_AUTH_SECRET ||= "api-test-secret-0123456789abcdef"

// Keep ordinary unit/DB tests independent of a developer's live-delivery configuration.
// The process-isolated activity integration suite opts in and supplies its own broker prefix.
if (!process.env.CSK_ACTIVITY_TEST) {
  delete process.env.REDIS_URL
}

Object.defineProperty(globalThis, "window", {
  value: {
    location: {
      origin: "http://localhost:3000"
    }
  },
  configurable: true
})

mock.module("@csk-hub/shared/core/logging", () => ({
  logger: {
    debug: mock(),
    info: mock(),
    warn: mock(),
    error: mock()
  }
}))
