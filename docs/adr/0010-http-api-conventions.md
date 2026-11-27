---
status: proposed
---

# HTTP API conventions

The OpenAPI 3.0.3 contract is generated from Hono Zod OpenAPI route schemas, and the TypeScript
client from that contract with Hey API. The contract is committed as `apps/api/openapi.json` and the
client under `apps/web/src/core/api-client/generated`; `bun run api:check` fails when a clean
`bun run api:generate` changes either. The schemas are the source of truth, so these rules apply to
them, and `apps/api/src/core/http` holds the one implementation of each:

- **Paths.** Application operations live under `/api/v1`. Existing public paths, such as
  Member ID's, keep their current URLs and representations.
- **Operation IDs.** Every route sets `operationId`: lower camelCase, verb then noun, unique
  across the API (`getCurrentActor`, `listEvents`, `publishPost`). It names the generated SDK
  function, so it never changes once released.
- **Errors.** Failures return JSON `{ "code": "<CODE>" }` with a stable upper-snake-case code:
  a shared one (`UNAUTHENTICATED`, `FORBIDDEN`, `NOT_FOUND`, `VALIDATION_FAILED`, `INTERNAL`) or a
  feature's. Clients branch and translate on the code; there is no human-readable message in the
  contract. Validation failures are 400 and add `issues: [{ path, code }]`, where `code` is a Zod
  issue code or a validation message ID. Authorization denials disclose nothing: no actor is 401,
  any other denial 403, and a feature answers 404 where existence itself is private.
- **Domain failures.** A command refused by a domain rule answers 409 with the feature's failure
  kind as its code (`group-name-taken` travels as `GROUP_NAME_TAKEN`), and documents every code it
  can return.
- **Commands.** A command with nothing to return answers 204.
- **Timestamps.** Instants are RFC 3339 strings in UTC with a `Z` suffix (`date-time`).
  Calendar dates without time are `YYYY-MM-DD` (`date`). Unix milliseconds are used only where an
  installed client already reads them (Member ID); never local offsets.
- **Pagination.** Collections that can grow use opaque cursors: request `?cursor=&limit=`, response
  `{ "items": [...], "nextCursor": string | null }`. `null` means the end. Small bounded
  collections return a plain `items` array. No offset pagination or total counts by default; a
  screen that already shows numbered pages and a count (the member directory) keeps `?page=` with
  `{ items, page, totalPages, total }`.
- **Nullability.** Response fields are always present. An absent value is `null`, declared
  `nullable`; fields are never omitted to mean "none". Request fields may be optional; an
  optional field that is omitted means "unchanged" and `null` means "clear".
- **Caching.** Every `/api/v1` response is `Cache-Control: private, no-store`, because each is
  personalised by the caller's session.
- **Cross-site writes.** Session cookies authenticate `/api/v1`, so a request with an unsafe
  method must carry an `Origin` that is Hub's public origin (or, with none configured, the API's
  own host); otherwise it is `403 FORBIDDEN`. Browsers send it, and Hub's own servers and native
  apps set it.
- **Permissions.** A response may include `permissions` for the current User as UI hints. They
  are computed per request, never cached, and every operation re-checks authority.

## Consequences

Routes document their failures with the shared helpers so error shapes stay uniform. New
conventions are added here before the first route needs them.
