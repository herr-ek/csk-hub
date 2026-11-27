# Codebase Structure

This guide records the structural preferences for CSK Hub. Future changes should preserve these patterns unless a feature needs a deliberate exception. Explain exceptions in the PR; significant architectural decisions follow the ADR guidance in [CONTRIBUTING.md](../CONTRIBUTING.md#architectural-decision-records).

For naming, function style, and comments, see [code-style.md](code-style.md). Use the [contribution guide's reading index](../CONTRIBUTING.md#which-guide-to-read) to select other documentation relevant to the task.

## Contents

- [Design vocabulary](#design-vocabulary)
- [Workspace packages](#workspace-packages)
- [Migration state](#migration-state)
- [HTTP API](#http-api)
- [Web app](#web-app)
- [Feature modules](#feature-modules)
- [Dependency direction](#dependency-direction)
- [Drizzle schema](#drizzle-schema)
- [Database operations](#database-operations)
- [Screens and React](#screens-and-react)
- [Reuse and duplication](#reuse-and-duplication)
- [UI quality](#ui-quality)
- [Tests](#tests)

## Design Vocabulary

Use the `codebase-design` vocabulary when discussing structure:

- **Module**: anything with an interface and an implementation.
- **Interface**: everything callers must know to use a module correctly, including invariants and error modes.
- **Seam**: where a module's interface lives and where behavior can vary.
- **Adapter**: a concrete implementation that satisfies an interface at a seam.
- **Depth**: leverage at the interface; prefer small interfaces that hide meaningful behavior.
- **Locality**: changes should concentrate in one place rather than spreading across callers.

Avoid shallow pass-through modules. A module earns its place when deleting it would push complexity back into multiple callers.

## Workspace Packages

The repository is a Bun workspace. Each package declares its own dependencies, tsconfig and tests:

- `apps/api` (`@csk-hub/api`): server code. Feature operations, queries and policies, database
  schema and migrations (`drizzle/`), the ops CLI and seeds (`scripts/`) and the database test
  harness and authorization suites (`test/`).
- `apps/web` (`@csk-hub/web`): browser code. Screens and components, browser-side services, the
  design system, translation catalogues (`messages/`) and static assets (`public/`).
- `packages/shared` (`@csk-hub/shared`): code both applications run, with no server dependencies:
  domain models, form schemas and validation message IDs, command states, the rich-text document
  schema, roles, locales and the enum value lists (`src/shared/enum-values.ts`). It imports nothing
  from the apps and uses relative imports only.

Inside each app, `@/*` is that app's `src`. Both apps import shared code as
`@csk-hub/shared/<path under packages/shared/src>`. The web app never imports API modules: types
for API data belong in `packages/shared` or, once the API publishes one, its generated client. Put
a module in `packages/shared` only when both applications run it.

Each package keeps the same `src` layout, so one feature may have files at the same relative path
in all three, for example its operations in `apps/api/src/features/<name>`, its screens in
`apps/web/src/features/<name>` and its model in `packages/shared/src/features/<name>`. The `src/...`
paths below are relative to whichever package holds the module.

Run `bun run tst`, `bun lint`, `bun typecheck` and `bun run format` from the repository root.
`bun run tst` runs each package's own tests; to run one package's tests, run `bun test` from its
folder.

## Migration State

The Hub is moving from Next.js to a Hono API and a Vite app. The API runs (see [HTTP API](#http-api)),
and so does the Vite app's shell: routing, session, translations, navigation and the sign-in
screens (see [Web app](#web-app)). Feature screens arrive area by area.
`apps/web/legacy-next/` holds the code that only runs under Next.js, at its former paths: routes,
Server Actions, `*.server.ts` session helpers, and the screens and tests that depend on them or on
API modules. It is excluded from typecheck, lint and tests. Port a module out of it with `git mv`;
do not import it or add to it.

Two API modules stand where Next.js supplied request state for feature services that are not
yet served over HTTP. They throw, and tests replace them: `getRequestSession` and
`getFreshRequestSession` in `core/auth/request-session.ts` (the ambient request's session, behind
`@/core/authz`'s `can`, `requirePermission` and `forCurrentRequest`) and `core/i18n/server.ts` (the
request's translator). A feature's HTTP slice replaces them with the resolved request its route
passes down. Work that outlives the response, outbox delivery, starts through the route's
`c.var.scheduleDelivery()` after the write commits.

## HTTP API

`apps/api/src/api/app.ts` assembles the API with `createApi(dependencies)`, which reads no
configuration, opens no listener and connects to nothing; `src/api/server.ts` binds the
configured Better Auth instance and database and serves it with `Bun.serve`. Better Auth is
mounted unchanged at `/api/auth/*`, outside the contract, from the one `createAuth(settings)` in
`core/auth`. Application operations live under `/api/v1`.

Shared HTTP conventions live in `apps/api/src/core/http`, one implementation each: the router
factory (`createRouter`), JSON request and response documentation, command responses, the stable
error codes and the domain-failure mapping, timestamp and cursor-pagination schemas, and the
resolved request. A feature defines its routes with `createRoute`, exports its router from
`features/<name>/http/index.ts` and mounts it in `app.ts`. Handlers call `c.var.resolveRequest()`
once per operation for a fresh actor; never take identity from the request body.

The OpenAPI contract (`apps/api/openapi.json`) and the web app's client
(`apps/web/src/core/api-client/generated`) are generated and committed. After changing a route,
run `bun run api:generate`; `bun run api:check` fails when either is stale. The generator runs from
`tools/openapi-client/`, which has its own `package.json` and lockfile and is not a workspace
member, because Hey API needs TypeScript 6.

## Web App

`apps/web` is a Vite React SPA with TanStack Router and TanStack Query. `src/app` is its
composition root: the route tree, the query client, the layouts and each area's list of pages in
`src/app/routes/`. A feature exports its screens from its `index.ts` and its query options from
its `queries.ts`; the router imports the queries statically and the screens lazily, so each
feature is a code chunk of its own. Screens call the API through the generated client
(`src/core/api-client`) and Better Auth through `authClient`. The
[web shell guide](../apps/web/src/app/README.md) covers the session, the access guards, caching
and how to add a page.

## Feature Modules

Prefer feature-oriented modules for product behavior. A future feature should keep its domain logic, write operations, read helpers, tests, and feature-specific UI close together instead of scattering them by technical layer.

Each package's source tree uses these top-level areas:

- `src/core`: app infrastructure, app shell wiring, external adapters, and explicitly shared domain definitions.
- `src/shared`: cross-feature presentation primitives and generic helpers.
- `src/features/<feature-name>`: product and domain behavior.

Use `src/features/<feature-name>` for durable product capabilities, not route groups or user roles. For example, `admin` is a surface, not a feature.

Every feature lives under `src/features`; none sit at the `src` root. The grouping is not about the individual feature — the `features` segment says nothing `user-management` does not already say. It is about the root: it keeps the number of top-level areas fixed as the product grows, and it gives features a shared path prefix, which is what makes the rules under Dependency Direction expressible as tests rather than maintained by convention.

Use `src/shared` only for genuinely cross-feature modules:

- `src/shared/ui/base`: reusable design-system primitives and low-level controls.
- `src/shared/forms`: reusable form types and generic form presentation helpers.
- `src/shared/hooks`: cross-feature client hooks.
- `src/shared/utils.ts`: stable generic utilities such as `cn`, used by generated UI components.

Use `src/core` for infrastructure, app shell modules, and stable application-wide domain contracts:

- `src/core/auth`: Better Auth setup and server plugins in the API, the auth client and route access in the web app, access control roles in shared.
  `src/core/auth/oauth` holds the Hub's OIDC provider: the scope and claim group catalogue, claim
  settings and eligibility, and sign-in continuation. The web app also uses `catalogue.ts` and
  `continuation.ts`, so they live in `packages/shared`; import modules directly, without a barrel.
- `src/core/authz`: application authorization with a server-only entrypoint for fresh actor
  resolution and enforcement. Pure policies evaluate feature-supplied resource and relationship
  attributes; only actor resolution reads the database. It depends on auth and database schemas,
  never features. See
  [authorization adoption](authorization.md) before migrating existing guards.
- `apps/api/src/core/db`: database client and schemas. `createDb(url)` makes a client for one connection string; `db` is the client for `POSTGRES_URL`, created on first use. Importing it reads no configuration.
- `packages/shared/src/core/org-structure`: fixed Group and Position catalogues, organisation policies, universal domain types, and pure date/coverage rules. Reads, commands, and management UI remain in `src/features/org-structure`.
- `src/core/email`: email delivery adapters.
- `src/core/i18n`: locale definitions (shared), locale-cookie handling, the `use-intl` façade and translation loading (web). Only this module imports the i18n library. See `apps/web/src/core/i18n/README.md` before adding translated UI.
- `src/core/preferences`: the application-wide user-preferences contract, including storage, runtime validation, backward-compatible defaults, and atomic partial updates used by app-shell and feature modules.

Do not promote code to shared space just because two files currently look similar. Promote only when the interface is stable and the shared module improves locality.

### Internationalization

Locale infrastructure belongs in `src/core/i18n`; translation catalogs are application-wide assets in `apps/web/messages/`. Add user-facing copy to every supported catalog in the same change. Read the [i18n guide](../apps/web/src/core/i18n/README.md) when changing copy, locale behavior, or translation integration; it owns the detailed conventions.

### Workflow-local structure

Keep a feature folder at its current level when it represents one coherent product capability, but group files inside it by meaningful workflow when that improves locality. Do not create folders mechanically or based on a fixed file-count threshold.

For example, a groups management feature may eventually be organized like this:

```text
src/features/groups/
  collection/
  detail/
  hierarchy/
  index.ts
```

The subfolders are illustrative workflow boundaries, not a required template. Shared group-specific actions, schemas, helpers, or types may remain at the `groups/` root when they genuinely serve multiple workflows. A folder should earn its place by keeping related changes together and reducing the knowledge required by callers.

### Feature guides

A feature may carry a `README.md` at its root for rules a reader cannot infer from the code around them — usually an obligation imposed from outside the feature, such as an ADR the feature has to keep satisfying. Keep it to what the code cannot say for itself; conventions that hold across the whole tree belong in this guide instead.

- [`apps/web/src/features/rich-text/README.md`](../apps/web/src/features/rich-text/README.md): how a feature consumes the editor, and how to add a node or mark to it — three lists and a stylesheet, no consumer changes.
- [`apps/api/src/features/org-structure/README.md`](../apps/api/src/features/org-structure/README.md): the rules the org-structure module enforces because the database cannot, and why application code writes its tables only through it.
- [`apps/api/src/features/events/README.md`](../apps/api/src/features/events/README.md): the rules the events module enforces because the database cannot, and why its commands check no permissions.

## Dependency Direction

Dependencies should point inward toward stable infrastructure and generic helpers:

- Both apps may import `packages/shared`; it imports neither app. The web app never imports the API.
- Feature modules may import `src/core` and `src/shared`.
- A feature may import another feature only through that feature's public entrypoint.
- `src/shared` may import other `src/shared` modules, but not `src/core` or `src/features`.
- `src/core` may import other `src/core` modules and `src/shared`, but not `src/features`.

Each package's `architecture.test.ts` enforces these rules for that package.

Prefer public entrypoints at feature and subfeature boundaries. Routes should import screens from entries such as `@/features/user-management`, not from deep implementation files like `@/features/user-management/users-screen`. Inside a feature or subfeature, local imports may target sibling implementation files directly.

## Drizzle Schema

Keep Drizzle schema files split by ownership under `apps/api/src/core/db/schema`. When the web app or a shared model needs an enum's values, the list lives in `packages/shared/src/shared/enum-values.ts` and the schema's `pgEnum` takes it.

- Auth-owned models stay in `auth.ts`.
- Choir organization models stay in their own schema file.
- Do not mix unrelated future module models into an existing schema file just because Drizzle allows it.
- Generated Drizzle client must not be hand-edited.

When a model decision is hard to reverse or establishes an important domain rule, use an ADR in `docs/adr/`, following [CONTRIBUTING.md](../CONTRIBUTING.md#architectural-decision-records).

## Database Operations

Database infrastructure — the client, schemas and TLS policy — belongs in `apps/api/src/core/db`. Application code consumes `POSTGRES_URL` and never chooses between local and production; see `apps/api/src/core/db/README.md`.

The database CLI (`apps/api/src/cli`, `bun run ops`) ships in the API image and is the only code that selects between databases; see `apps/api/src/cli/README.md`. Development-only helpers — reset, seeds and the demo dataset — belong in `apps/api/scripts/dev`, which stays out of the image. Packaging and hosting belong in `deploy/`.

## Screens And React

Keep route definitions thin. A route should compose modules; it should not become the main implementation of a feature.

For screens with real behavior, split along meaningful seams:

- route module: routing, loading the initial screen, and composing the screen
- screen module: page-level layout and workflow orchestration
- feature UI modules: reusable or locally composed UI sections
- server/write modules: mutations, validation, authorization, and persistence
- query/read modules: data loading shaped for the screen

Prefer small, named UI modules when they protect locality. Avoid splitting JSX mechanically into tiny fragments that do not reduce knowledge required by callers.

### Read functions

Expose focused read functions directly rather than collecting unrelated screen reads in a broad query object. Names should describe the workflow and contract, such as `listGroupCollection`, `getGroupDetail`, or `getGroupHierarchy`.

Each read function should serve one caller or one coherent workflow and return a deliberately shaped result. A screen-shaped result is appropriate when it keeps persistence and composition details behind the module boundary; “focused” does not mean that every caller must assemble raw entity data itself. Separate workflows should have separate read functions even when they share lower-level service operations.

Focused reads improve locality, make data dependencies explicit, reduce accidental over-fetching, keep return types understandable, and give each workflow a stable testable seam. Avoid a single query function or return type that combines the needs of collection, detail, hierarchy, and other unrelated screens.

### Authority in the API

Protected reads and commands use `@/core/authz`: `requirePermission` establishes authority and
returns the authenticated actor, while `can` supplies UI hints. Messaging uses `app.access`
for fresh active identity, then applies its own Conversation access rules. See
[the adoption guide](authorization.md) for transaction and resource requirements. Never pass cached session claims or submitted actor IDs as authority.

HTTP routes resolve authority with `c.var.resolveRequest()`, which validates the request's session
with `readFreshSession` from `core/auth/request-session.ts` on every operation. Validation must
bypass the cookie cache and disable refresh, so it cannot attempt a separate-connection write
during a protected operation. The response carries the cookies that read sets, which delete a
revoked or expired session's cookies. Authz reloads the User's active status and
roles; features load resource facts and coordinate locks themselves. Native Better Auth endpoints
retain their own authentication and User/Session permissions. Do not cache an authorization result.
Direct `auth.api.getSession()` calls stay confined to that module.

### Server-only code

Everything in `apps/api` is server code and runs only in the API process; the web app cannot
import it, which its architecture test enforces. Universal schemas, types, constants and pure
validation belong in `packages/shared`.

## Reuse And Duplication

Avoid duplicate business rules, validation rules, Drizzle query shapes, and UI interaction patterns. Extract a module when reuse creates a stable interface and reduces future edits.

Do not extract too early:

- Two similar call sites can stay duplicated while the concept is still unclear.
- Three or more similar call sites should trigger a design check.
- Cross-feature duplication should be reviewed with the deletion test before extracting.

## UI Quality

Design mobile-first and responsive from the first implementation pass. Screens should work well on narrow viewports before desktop refinements are added.

Prioritize existing shadcn/ui-style components from `apps/web/src/shared/ui/base` for common controls, layout primitives, dialogs, menus, tables, forms, feedback, and navigation. Add or adapt reusable UI primitives there when the pattern is genuinely shared; keep feature-specific compositions inside the feature module.

Prioritize fast perceived feedback:

- use pending states for mutations
- use optimistic updates when the rollback behavior is clear
- keep navigation and form interactions responsive
- avoid blocking the whole page when a smaller pending state is enough

Prefer composable, editable UI over one large TSX file. If changing a repeated visual or workflow pattern would require edits in several files, introduce or reuse a deeper UI module.

## Tests

Test through module interfaces. If a test needs to reach into implementation details, reconsider the module shape.

Prefer focused tests for domain logic, validation, authorization, write behavior, and meaningful query transformations. Routine unit tests for `.tsx` files and presentational components are not required. UI tests should cover meaningful user-visible workflows and regressions rather than snapshots or implementation details.

Use a limited number of high-value end-to-end tests for important workflows. Add a lower-level UI test only when it protects a durable user-visible regression that is not better covered through end-to-end testing. Temporary implementation-specific UI tests may be useful during development, but should be removed afterward unless they protect such a regression.

API tests that cross the HTTP boundary use `createApiHarness` from `apps/api/test/api.ts`: the real
API and Better Auth over a disposable database, with sign-in, the generated client and helpers that
change a User's authority behind the API's back.

Browser journeys live in `e2e/` and run with `bun run e2e` against the real API and web app, in
dev mode or against the Compose stack (`--stack`). Each feature area adds a happy path and a
relevant invalid, expired or denied path; see [`e2e/README.md`](../e2e/README.md).

When adding a seam, only introduce an adapter abstraction when at least two adapters are real or imminent. One adapter usually means the seam is hypothetical.
