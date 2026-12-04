import { type OidcClientCommand, updateOidcClient } from "@csk-hub/api-client"
import { mutationOptions } from "@tanstack/react-query"
import { read } from "@/core/api-client/result"
import { authClient } from "@/core/auth/auth-client"
import { oidcClientsQuery } from "./queries"

/**
 * Creates, edits, rotates or disables an OIDC client; resolves to the credentials to show once,
 * if the command issued new ones. The client list refreshes without being awaited.
 */
export const updateOidcClientMutation = mutationOptions({
  mutationFn: async (command: OidcClientCommand) => (await read(updateOidcClient({ body: command }))).credentials,
  onSuccess: (_credentials, _command, _context, { client }) => {
    void client.invalidateQueries({ queryKey: oidcClientsQuery.queryKey })
  }
})

/** Answers the OAuth consent the signed request asks for. Better Auth then sends the browser on. */
export const oauthConsentMutation = mutationOptions({
  mutationFn: async (accept: boolean) => {
    const result = await authClient.oauth2.consent({ accept })
    if (result.error) throw new Error("The consent was not recorded.")
  }
})
