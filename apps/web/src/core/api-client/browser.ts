import type { Client } from "@csk-hub/api-client/client"

/**
 * Configures the generated client for browser code, once at start-up (`app/main.tsx` passes the
 * generated default `client`, which every SDK call uses). Requests go to the page's own origin
 * with the session cookie; the browser sets `Origin` on writes, which the API requires.
 *
 * Calls `onUnauthenticated` when a command (any request but a GET) answers 401: the session ended
 * or the account changed status. Reads answering 401 reach the query cache instead
 * (`createQueryClient`), which reloads the session only for reads on screen.
 */
export function configureBrowserApiClient(client: Client, onUnauthenticated: () => void) {
  client.setConfig({ baseUrl: "", credentials: "same-origin", cache: "no-store" })
  client.interceptors.response.use((response, request) => {
    if (response.status === 401 && request.method !== "GET") onUnauthenticated()
    return response
  })
}
