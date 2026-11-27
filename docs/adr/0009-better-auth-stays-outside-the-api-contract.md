---
status: proposed
---

# Better Auth stays outside the API contract

The Hono API mounts Better Auth's handler unchanged under `/api/auth/*`, including the OIDC
provider and its discovery documents. Clients call those endpoints through Better Auth's own
client, not through the generated client. The OpenAPI contract (`apps/api/openapi.json`) describes
only the application's operations under `/api/v1`, plus the existing Member ID paths as they move.

Better Auth owns sign-in, sessions, cookies, trusted origins, CSRF checks, passkeys, two-factor,
magic links, its admin endpoints and the OAuth endpoints. Its client already tracks those endpoints
and their plugin types release by release. Copying them into our contract would make us maintain a
second, drifting description of behaviour we do not own, and a hand-written proxy could weaken its
origin and cookie checks.

## Consequences

- Every host builds its instance with `createAuth`, so identity rules cannot diverge. No instance
  carries a framework plugin such as Next.js cookie forwarding.
- Application operations never take identity from the body. They resolve a fresh session and
  actor from the request's own cookies (`resolveRequest`), which reloads the User so revocation,
  expiry, deactivation and role changes apply to the next protected operation.
- `GET /api/v1/me` (`getCurrentActor`) is the contract's view of identity: trusted actor facts,
  not Better Auth's cached session. Clients use it after a 401 or account-status event.
- Better Auth's own OpenAPI reference (`/api/auth/reference`) remains available for its endpoints.
  A native client that cannot use the Better Auth client needs a separate decision.
