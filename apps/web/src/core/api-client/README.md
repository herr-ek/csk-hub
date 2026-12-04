# Web API client

The web app reaches authoritative behaviour only through Hub's HTTP API, using the client
generated into `generated/` (`bun run api:generate`; never edit it). Better Auth's endpoints are
outside the contract: use `authClient` from `core/auth/auth-client.ts` for them.

- `browser.ts`: `configureBrowserApiClient`, which `app/main.tsx` calls once at start-up on the
  generated default `client` from `@csk-hub/api-client`. Every SDK call uses that client, so
  features don't pass one. Requests are same-origin with the session cookie; the browser supplies
  `Origin` on writes, which the API requires. A command answering 401 reloads the session
  (`connectSessionSync` in `core/auth/session-sync.ts`). Tests replace the network with
  `client.setConfig({ baseUrl, fetch })` and restore the config after.
- `result.ts`: `read()` unwraps a read for a query, throwing `ApiRequestError` (status and stable
  error code); `isUnauthenticated` and `isUnavailable` classify failures for the router;
  `errorKind` is the one mapping from an API error code to the kebab-case kind features translate;
  `QueryData<typeof someQuery>` names the data a query resolves to.
- `command.ts`: `command()` unwraps a write for a mutation's `mutationFn`: what the API answered,
  or a `CommandError` naming the kind the form translates.
- `refresh.ts`: `refreshReads()` marks every cached read except the session stale, when the
  activity stream missed events. Writes invalidate only their own feature's reads.
- `form.ts`: `formText`, `formValue`, `formValues` and `formFlag` read a submitted form into a request body.
- `capabilities.ts`: the signed-in User's name, photo, saved locale and capabilities, as UI hints
  only, and the freshly resolved current actor.

How pages load queries and how features write through mutations is in the [web shell guide](../../app/README.md#writes).
