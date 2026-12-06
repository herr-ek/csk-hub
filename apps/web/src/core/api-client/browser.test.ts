import { expect, test } from "bun:test"
import { createClient } from "@csk-hub/api-client/client"
import { configureBrowserApiClient } from "./browser"

test("requests go to the page's origin with the session cookie and skip the HTTP cache", () => {
  const client = createClient()
  configureBrowserApiClient(client)
  expect(client.getConfig()).toMatchObject({ baseUrl: "", credentials: "same-origin", cache: "no-store" })
})
