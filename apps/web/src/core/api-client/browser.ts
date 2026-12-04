import type { Client } from "@csk-hub/api-client/client"

/**
 * Configures the generated client for browser code, once at start-up (`app/main.tsx` passes the
 * generated default `client`, which every SDK call uses). Requests go to the page's own origin
 * with the session cookie; the browser sets `Origin` on writes, which the API requires. A command
 * answering 401 reloads the session through `connectSessionSync`.
 */
export function configureBrowserApiClient(client: Client) {
  client.setConfig({ baseUrl: "", credentials: "same-origin", cache: "no-store" })
}
