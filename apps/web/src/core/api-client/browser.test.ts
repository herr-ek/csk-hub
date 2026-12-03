import { expect, test } from "bun:test"
import { getCurrentCapabilities, updateLocalePreference } from "@csk-hub/api-client"
import { createClient } from "@csk-hub/api-client/client"
import { configureBrowserApiClient } from "./browser"

function configuredClient(status: number) {
  const requests: Request[] = []
  const unauthenticated: string[] = []
  const client = createClient()
  configureBrowserApiClient(client, () => unauthenticated.push("reload"))
  // The browser resolves the same-origin path; the test only needs an absolute URL to build a Request.
  client.setConfig({
    baseUrl: "http://hub.test",
    fetch: Object.assign(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        requests.push(new Request(input, init))
        return Response.json({}, { status })
      },
      { preconnect: fetch.preconnect }
    )
  })
  return { client, requests, unauthenticated }
}

test("requests go to the page's origin with the session cookie and skip the HTTP cache", () => {
  const client = createClient()
  configureBrowserApiClient(client, () => {})
  expect(client.getConfig()).toMatchObject({ baseUrl: "", credentials: "same-origin", cache: "no-store" })
})

test("a command answering 401 reloads the session", async () => {
  const { client, requests, unauthenticated } = configuredClient(401)
  await updateLocalePreference({ client, body: { locale: "en" } })
  expect(requests.map((request) => request.method)).toEqual(["PUT"])
  expect(unauthenticated).toEqual(["reload"])
})

test("a read answering 401 leaves the session to the query cache", async () => {
  const { client, unauthenticated } = configuredClient(401)
  await getCurrentCapabilities({ client })
  expect(unauthenticated).toEqual([])
})
