---
status: proposed
---

# A Bun workspace with independently built API and web applications

The repository is a Bun workspace: `apps/api` (the server, its ops tooling, schema and
migrations), `apps/web` (the browser application) and `packages/shared` (code both applications
run). Each package declares its own dependencies, tsconfig and tests, and uses TypeScript 7. Files
keep their `src/...` layout inside their package, so one feature may have API, web and shared parts
at the same relative path. The web app does not import API modules.

We do this to replace Next.js with an HTTP API and a single-page app that build and deploy on their
own, and to keep one authoritative implementation of each feature rule: it lives in the API, where
every client reaches it.

## Consequences

- Types for API data reach the web app through the API's published contract or `packages/shared`,
  never through an import of API code. A module moves to `packages/shared` only when both
  applications run it.
- `packages/shared` imports neither app and has no server dependencies.
- Enum value lists that the web app or a shared model needs live in `packages/shared`; the Drizzle
  schema takes them.
- Each package carries its own tsconfig path aliases (`@/*` for its own `src`,
  `@csk-hub/shared/*`).
- Each package has its own architecture test, so a forbidden dependency fails that package's tests.

## The contract generator's tool folder

Hey API, which generates the web app's client from the API's OpenAPI document, needs the
TypeScript 6 compiler API, while the workspace uses TypeScript 7. The generator therefore lives in
`tools/openapi-client/` with its own `package.json` and lockfile, outside the workspace and the
root typecheck. `bun run api:generate` installs it there on demand. There is no contract package:
the document is committed in `apps/api` and the client in `apps/web`, which only imports it.
