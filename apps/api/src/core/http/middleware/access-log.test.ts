import { afterEach, beforeEach, describe, expect, type Mock, spyOn, test } from "bun:test"
import { logger } from "@csk-hub/shared/core/logging"
import { requestId } from "hono/request-id"
import { apiErrorHandler, createRouter } from "@/core/http"
import { accessLog } from "./access-log"

function api() {
  const members = createRouter().get("/members/:memberId", (c) => c.json({ id: c.req.param("memberId") }))
  return createRouter()
    .use(requestId(), accessLog)
    .route("/api/v1", members)
    .get("/api/v1/failure", () => {
      throw new Error("boom")
    })
    .get("/api/realtime/events", (c) => c.body("data: {}\n\n", 200, { "content-type": "text/event-stream" }))
    .onError(apiErrorHandler([]))
}

describe("access log", () => {
  let info: Mock<typeof logger.info>
  let error: Mock<typeof logger.error>
  beforeEach(() => {
    info = spyOn(logger, "info").mockImplementation(() => {})
    error = spyOn(logger, "error").mockImplementation(() => {})
    // Another test file may still hold a spy on the shared logger; count only this test's calls.
    info.mockClear()
    error.mockClear()
  })
  afterEach(() => {
    info.mockRestore()
    error.mockRestore()
  })

  test("logs each request by its route pattern, without path values or the query string", async () => {
    const response = await api().request("/api/v1/members/user-1?token=secret")

    expect(response.status).toBe(200)
    expect(info).toHaveBeenCalledTimes(1)
    expect(info).toHaveBeenCalledWith("api.request", {
      requestId: response.headers.get("x-request-id"),
      method: "GET",
      route: "/api/v1/members/:memberId",
      status: 200,
      durationMs: expect.any(Number)
    })
    expect(JSON.stringify(info.mock.calls)).not.toContain("secret")
    expect(JSON.stringify(info.mock.calls)).not.toContain("user-1")
  })

  test("logs the status an error was answered with, under the ID the error log carries", async () => {
    const response = await api().request("/api/v1/failure")
    const id = response.headers.get("x-request-id")

    expect(response.status).toBe(500)
    expect(id).toBeTruthy()
    expect(error).toHaveBeenCalledWith("api.unhandled_error", expect.objectContaining({ requestId: id }))
    expect(info).toHaveBeenCalledWith("api.request", expect.objectContaining({ requestId: id, status: 500 }))
  })

  test("does not log an event stream as one long request", async () => {
    const response = await api().request("/api/realtime/events")

    expect(response.status).toBe(200)
    expect(info).not.toHaveBeenCalled()
  })
})
