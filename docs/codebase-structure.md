# Codebase structure

Use this guide to place modules, choose dependency boundaries, and decide where to test.
Explain deliberate exceptions in the PR. For naming and comments, see [code style](code-style.md).
For significant architecture decisions, see the [ADR guidance](../CONTRIBUTING.md#architectural-decision-records).

## Workspace packages

| Package | Owns |
| --- | --- |
| `apps/api` (`@csk-hub/api`) | Hono routes, server reads and commands, database schema and migrations, and the database CLI in `src/cli`. |
| `apps/web` (`@csk-hub/web`) | Vite SPA, screens, browser services, design system, translation catalogues, and static assets. |
| `packages/shared` (`@csk-hub/shared`) | Domain models, form schemas, validation message IDs, and other code both apps run. |
| `packages/api-client` (`@csk-hub/api-client`) | Generated TypeScript SDK and wire types used by the web app and API HTTP tests. |

Inside each app, `@/*` resolves to that app's `src`. Both apps import shared code as
`@csk-hub/shared/<path under src>`. Keep a module in its owning app until both apps run it.
Use the API client for wire types and shared modules for domain types.

Run `bun test` from the repository root to run the deployment, shared, API, and web suites.
`bun run tst` uses the dots reporter. The root runner launches each workspace suite in its own
directory. To filter workspace tests by file or name, run `bun run test` from that workspace and
pass the Bun test arguments there. The API test script loads the repository's `.env` for local
integration services and its test preload forces log-mode email. Typechecking, contract
regeneration, and API HTTP tests cover the generated client.

## Feature modules

- Use `src/features/<feature-name>` for a durable product capability. Keep related
  operations, reads, tests, and UI together. Admin is a surface that composes several
  features. Group related files by workflow when a feature grows.
- Use `src/core` for infrastructure and stable application-wide contracts. For example,
  shared `core/org-structure` owns the fixed catalogue and date rules. The org-structure
  features own commands, reads, and management screens.
- Use `src/shared` for generic cross-feature helpers and presentation primitives.
  Reuse common controls from web `src/shared/ui/base` and form helpers from
  `src/shared/forms`.

The apps and shared package can place one feature's modules at the same relative
path. Use feature READMEs for local rules that are hard to infer from code, such as the
invariants documented by [Events](../apps/api/src/features/events/README.md) and
[org-structure](../apps/api/src/features/org-structure/README.md).

## Dependency direction

- Both apps may use the shared and API client packages. Those packages stay independent of
  app code. The web app reaches the API over HTTP.
- Features may import `core` and `shared`. Cross-feature imports go through a public
  entrypoint, including the web app's public `queries.ts` modules.
- `core` may import other `core` modules and `shared`. `shared` imports stay within
  `shared` for local dependencies.

The API, web, and shared packages have architecture tests. Their checks are tailored to
each package. See the [API](../apps/api/architecture.test.ts),
[web](../apps/web/architecture.test.ts), and [shared](../packages/shared/architecture.test.ts)
suites for the enforced boundaries.

## HTTP and web

`apps/api/src/api` assembles the Hono API: `createHost` builds the services once, and
`createApi(host)` composes the middleware and routers. Use the [HTTP API guide](http-api.md#api-assembly)
for the files, route implementation, authority resolution, and SDK generation. Routes schedule
delivery through `c.var.services.scheduleDelivery()` after their write commits. See the
[authorization guide](authorization.md) for transaction boundaries.

### Service dependencies

Every exported API service or command takes `(deps, input)`:

- `deps` comes first. It is the feature's access object, such as `PostAccess`
  (`{ database, withAccess }`), `EventsAccess` or `MessagingContext`, or `database` alone when
  the function needs no actor.
- `input` holds the operation's arguments, as one object when there is more than one:
  `saveDraftCommand(access, { postId, content, publish, revision })`.

Pass infrastructure with state or side effects as a dependency: the database, Better Auth,
the delivery scheduler, the Redis broker (`connectBroker`) and the mail sender (Better Auth's
`mailer`). The API's host (`createHost` in `api/host.ts`) builds them once and is the only module
that decides how they connect; tests replace them through the host or the function they test. Services take
`database` as an argument instead of importing a global, so they can run inside a caller's
transaction and on a test database. Read-only
configuration (`getEnv()`) and the logger may be imported directly.

`apps/web/src/app` composes routes, layouts, and the query client. Keep routes thin.
Features export their screens through their entrypoint and query options separately.
Keep screen layout and orchestration in the screen, with reads and writes in focused
modules. Read functions should return the data needed by one workflow, such as a Group's
detail or history, so callers can use the result directly. See the
[web shell guide](../apps/web/src/app/README.md) for page setup and caching, and the
[i18n guide](../apps/web/src/core/i18n/README.md) for user-facing copy.

## Database

Split Drizzle schema files by ownership under `apps/api/src/core/db/schema`. When an enum
is used by both apps, put its values in `packages/shared/src/shared/enum-values.ts` and
use that list in the schema. For schema generation, connections, and TLS, see the
[database guide](../apps/api/src/core/db/README.md).

The [database CLI](../apps/api/src/cli/README.md) ships in the API image. Development
reset and seed scripts live in `apps/api/scripts/dev`. See [deployment](../deploy/README.md)
for packaging and hosting.

## Reuse

Keep business and validation rules in one place. Extract shared code when it gives
callers a stable interface and keeps future changes together. Similar code can stay
local while the workflows evolve. Introduce an adapter abstraction when there are
multiple actual or imminent implementations.

## Tests

Test through module interfaces. Prioritize domain rules, validation, authorization,
write behavior, and meaningful read transformations. Cover important user-visible
workflows and regressions with focused browser journeys. Add a lower-level UI test
when it covers a durable behavior the journeys cannot cover well.

- API HTTP tests use [`createApiHarness`](../apps/api/test/api.ts) for the real API and
  Better Auth over a disposable database.
- [Browser journeys](../e2e/README.md) run against the API and web app in dev mode or
  against the Compose stack. Cover a happy path and a relevant invalid, expired, or
  denied path for each feature area.
