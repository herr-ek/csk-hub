# TODO: structure follow-ups from the Hono + Vite migration review (PR #199)

This list comes from a structural review of PR #199 (`migration/hono-vite`, reviewed at
`497ad745`). Functionality and acceptance tests were taken as correct. The review covered only
**how the code is plumbed**: the API composition root, HTTP core, auth binding, the generated API
client, web bootstrap, routing and session wiring, and where feature code should use native
TanStack, Hono or Vite APIs instead of patterns carried over from Next.js.

**Goal.** Every file and function should make sense when read on its own. Next.js used to hide
the routing and request plumbing. Hono and Vite expose it, so it must be explicit, consistent and
in one place.

All items below were agreed with the maintainer. They are grouped by when to do them:

- **Part A: before merging PR #199.** API plumbing. The changes are contained and mechanical, and
  they set the pattern every new endpoint copies.
- **Part B: straight after merge, one PR each.** Web routing and plumbing. Each touches every
  route, so it stays out of the 68k-line PR.
- **Part C: feature code.** Adopt native library APIs, one feature first to set the pattern, then
  roll out.
- **Part D: considered and rejected.** Don't redo these.

## Before you start (every item)

- Read `AGENTS.md` and `CONTRIBUTING.md` (section "Which guide to read"). Read
  `docs/code-style.md` when writing code and `docs/codebase-structure.md` when moving modules.
- API route conventions live in `docs/http-api.md`. Web shell conventions live in
  `apps/web/src/app/README.md`. **Update these guides in the same change** when an item changes a
  convention they describe; most items here do.
- After any change to an API route or schema, run `bun run api:generate` and commit
  `apps/api/openapi.json` and `packages/api-client/src/generated` together.
- Verify with `bun run pr` (tests, lint, typecheck, `api:check`). If you touched routing,
  session or realtime, also run the e2e suite (`bun run pr:full`, which needs PostgreSQL and
  Redis, see `CONTRIBUTING.md`).
- Architecture tests (`apps/api/architecture.test.ts`, `apps/web/architecture.test.ts`,
  `packages/shared/architecture.test.ts`) enforce the layering. Moving files may require
  updating them. Keep the rule, adjust the paths.
- No behaviour changes unless an item says so. The aim is restructuring.

---

## Part A: API plumbing (before merge)

Paths are relative to `apps/api/src`.

### A1. One authentication middleware instead of a `caller` helper per feature (done)

**Status.** Done with A7. Left over: `requireMember` is declared per route
(`createRoute({ middleware })`) or per path prefix, because a router-wide `use()` on a router
mounted at the root runs for every path; as a result a signed-out request is now answered 401
before its input is validated, instead of 400.

**Problem.** Every protected handler starts the same way: `await c.var.resolveRequest()`, then
`authorization.requirePermission({ action: "app.access" })`. Each feature wrote its own helper,
and the "access" objects they build all have different shapes:

| File | Helper | Builds |
|---|---|---|
| `features/posts/http/context.ts` | `caller(c)` | `PostAccess`: `{ database, withAccess }` |
| `features/events/http/context.ts` | `caller(c)`, `administrator(c)` | `EventsAccess`: `{ database, authorize }` |
| `features/messaging/http/context.ts` | `caller(c)` | `MessagingContext`: `{ database, authorize(request, connection?) }` |
| `features/members/http/routes.ts` | `viewer(c)` | `{ authorization, actor }` |

Other routers call `c.var.resolveRequest()` inline: `org-structure/http/routes.ts`,
`org-structure/http/organisation.ts`, `notification-broadcast/http/routes.ts`,
`user-management/http/routes.ts`, `oidc-clients/http/routes.ts`,
`oidc-clients/http/admin-routes.ts`, `account/http/routes.ts` and `session/http/routes.ts`.

**Do.**
1. In `core/http`, add a `requireMember` middleware (built with `createMiddleware`). It calls
   `resolveRequest()` once, requires `app.access`, and sets `c.var.actor`,
   `c.var.authorization` and `c.var.request` (the full `ResolvedRequest`, for routes that need
   `impersonatedBy`, `sessionId` or `sessionUserId`). Add a `MemberEnv extends ApiEnv` type for
   these variables. A missing actor throws `AuthorizationDeniedError`, which `handleApiError`
   already maps to 401 or 403.
2. Apply it where routers are mounted in `api/app.ts`, or per router with `router.use(...)`.
   Routes that must work without an active actor keep calling `resolveRequest()` themselves:
   - realtime, which returns 204 instead of 401 (`core/realtime/http.ts`);
   - push-binding removal on sign-out (it uses `sessionUserId`, see `account/http/routes.ts`);
   - possibly account activation (`POST /account/activation`, which runs on a magic-link
     session) and OAuth consent (`oidc-clients/http/routes.ts`). Read each handler to see
     whether it needs `app.access` before moving it behind the middleware.

   List these exceptions explicitly in a comment at the mount point.
3. Keep each feature's access adapter, but make it a pure function of `(database, actor,
   authorization)` named after the feature, e.g. `postAccess(...)`. Put it in the feature's
   `http/context.ts` and stop resolving the request there. Delete `caller` and `viewer`.
4. Move the lazy `resolveRequest` getter and the Set-Cookie forwarding (`bindRequest` in
   `api/app.ts`) into a `core/http/middleware/bind-request.ts` that the new middleware sits on
   top of. No handler should touch Set-Cookie forwarding.
5. Update `docs/http-api.md` ("Route implementation"). It currently tells authors to call
   `c.var.resolveRequest()` once per operation.

**Done when** no feature file outside the listed exceptions calls `resolveRequest()`, and each
handler reads `c.var.actor` or `c.var.authorization`.

**Watch out.** Keep the "resolve once per operation" property: the middleware runs once per
request. The authorization rechecks inside transactions (`authorizationForValidatedUser(...)`
in posts and messaging) are intended. Keep them inside the feature adapters (see ADR 0007 and
`docs/authorization.md`).

### A2. One way to assemble a feature router (done)

**Status.** Done with A3; the style is in `docs/http-api.md`. Left over: posts and org-structure
now add their routes in router order, so `openapi.json` and the generated client were regenerated
with paths in a new order (the contract is otherwise identical). The Event page
(`events/http/calendar.ts`) stays a plain `.get()` with a UUID-only matcher plus
`openAPIRegistry.registerPath`, so it cannot claim `/events/managed`. The members and messaging
`onError` handlers are now chained, and wait for A6.

**Problem.** There are three styles:
- `register*Routes(router)` functions called in sequence from `http/index.ts`: posts, events,
  messaging, and the group and history routes in org-structure. In
  `features/posts/http/index.ts` the call order matters, because fixed paths such as
  `/posts/drafts` must be registered before `/posts/{postId}`.
- A chained `createRouter().openapi(route, handler)…` over a `routes = { … }` object: members,
  user-management, account, notification-broadcast.
- Inline `createRoute` constants with a chain: `session/http/routes.ts`, `core/realtime/http.ts`.

**Do.**
- Use one style everywhere. **Chosen style:** each file under `http/` declares its
  `createRoute(...)` constants at the top, then exports one chained router:
  `export const postFeedRouter = createRouter().openapi(listNewsFeed, …).openapi(…)`.
- `http/index.ts` combines a feature's routers with
  `createRouter().route("/", a).route("/", b)`.
- Where path order matters, keep the fixed-path router first in `index.ts`, with a one-line
  comment saying why.
- Remove the `register*` functions.
- Document the style in `docs/http-api.md`.

**Done when** `grep -rn "export function register" apps/api/src/features` returns nothing.

### A3. Typed error-response helpers (done)

**Status.** Done with A2. `apiError` stays, now generic so its status and code keep their literal
types: features use it for their own codes, and `handleApiError` and the body limit use it for
413. Left over: `handleMessagingError` still builds its body with `c.json`; it goes with A6.

**Problem.**
- Handlers write error bodies inline, `c.json({ code: "NOT_FOUND" as const }, 404)`, 29 times
  across 13 files. They do this because OpenAPIHono's typed handlers need literal types, which
  `apiError(c, status, code)` loses, so `apiError` appears only once in features.
- `features/posts/http/compose.ts` documents its 500 as
  `{ …, content: errorResponses[401].content }`, which borrows the 401's content.

**Do.** In `core/http/errors.ts`:
- Add `unauthenticated(c)`, `forbidden(c)`, `notFound(c)` and `internalError(c)`. Each returns
  `c.json({ code: "X" as const }, <literal status>)`.
- Add `errorResponses[500]`.

Then:
- Replace every inline error body and the borrowed 401 content.
- Decide whether `apiError` stays, for middleware such as the body limit; delete it if nothing
  needs it.

**Done when** `grep -rn 'c.json({ code: "' apps/api/src/features` returns nothing and the
contract is unchanged (`bun run api:check` passes without regenerating anything).

### A4. Split `api/app.ts` (done)

**Status.** Done with A5; the files are described in `docs/http-api.md` ("API assembly"). The
body limit moved to `core/http/middleware/body-limit.ts` too, so `MAX_REQUEST_BODY_BYTES` is
imported from `@/core/http`. `applicationRoutes` keeps its mount order and `getApiContract()`
mounts realtime before it, as `createApi` does, so `openapi.json` is byte-for-byte unchanged.
The `Api` type was removed (nothing used it). Left over: A8 still has to reword the body limit's
"Server Action" comment, now in `body-limit.ts`.

**Problem.** `createApi` (`api/app.ts`) does eight jobs:
- it mounts Better Auth and the OAuth well-known document;
- it binds services;
- it sets `Cache-Control`;
- it limits body size;
- it runs two variants of the Origin (CSRF) check (lines 86–108, with `isHubOrigin` at line 44);
- it mounts realtime;
- it mounts the feature routers;
- `getApiContract` rewrites the generated document afterwards.

`host` is optional only so contract generation can build the app without one. That is where
`const bound = host && …`, `if (!bound) return next()` and the `host?.` checks come from.

**Do.**
- `core/http/middleware/same-origin.ts`: `isHubOrigin` plus two named middlewares,
  `requireHubOriginForWrites` (for `/api/v1`) and `requireHubOriginForStream` (realtime: writes,
  and any request that carries an Origin).
- `core/http/middleware/no-store.ts`: the `Cache-Control: private, no-store` header.
- `core/http/middleware/bind-request.ts`: see A1.
- `api/routes.ts`: the list of feature routers as one `applicationRoutes` value, exported on its
  own.
- `api/contract.ts`: `getApiContract`, built from `applicationRoutes` plus the realtime router,
  **without a host**. Then make `host` required in `createApi` and delete the `bound`/`host?.`
  branches. Update `scripts/api/export-contract.ts` to match.
- `api/app.ts` keeps only composition: mount auth, apply middleware, mount routers, `onError`
  and `notFound`. It should fit on one screen.

**Done when** `createApi` has no optional host, and `bun run api:check` reports no change to the
contract.

### A5. One function that builds the host (done)

**Status.** Done with A4. `createHost(env, { publicOrigin, startDelivery, shutdown? })` returns
`{ host, database, delivery }`. `startDelivery(database, policy)` replaced the planned
`scheduleDelivery` option, because both delivery modes need the database the host creates: the
server passes `startActivityWorker` and stops the returned worker; Vercel wraps
`createRequestDelivery`. `ApiHost.scheduleDelivery` and `resolveRequest` are now required, and
`ApiServices` is a `Pick` of `ApiHost`. A7 step 3 (Redis broker and mail sender behind the host)
was done later; see A7's status. The features' "realtime enabled" checks still read `REDIS_URL`,
as the "Not in scope" note below allows.

**Problem.** `api/server.ts` and `api/vercel.ts` both repeat the start-up wiring: env, then
`createDb`, then `createConfiguredAuth`, then `conversationActivityPolicy`. Also, `ApiHost` and
`ApiServices` in `core/http/request-context.ts` are nearly the same type.

**Do.**
- Add `api/host.ts` exporting `createHost(env, { scheduleDelivery, shutdown?, publicOrigin })`.
  It returns a complete `ApiHost` and owns the `conversationActivityPolicy` wiring. Both entry
  points call it and keep only what differs between them:
  - the standalone server starts the worker and handles signals;
  - Vercel uses `waitUntil` delivery, and drops the `publicOrigin` pin on preview deployments.
- Merge `ApiServices` into `ApiHost`, or make `ApiServices` a `Pick` of it, so there is one
  definition.

**Not in scope.** `getEnv().REDIS_URL` is read in many places (`core/realtime/*`,
`features/*/refresh.ts`, `features/messaging/activity/events.ts`,
`features/notification-broadcast/service.ts`). The review flagged the read inside the handler in
`core/realtime/http.ts:91`, but the pattern is everywhere. Leave it as it is unless a later
change injects a "realtime enabled" flag through the host everywhere at once.

### A6. Remove sub-router `onError` handlers (done)

**Status.** Done with the second approach, for both features: Messaging throws
`MessagingAccessError` from about thirty places, most inside transactions, so results would have
reached through every caller. Each feature's `http/errors.ts` builds its answer with
`answerDomainError(ErrorClass, answer)`; `api/domain-errors.ts` lists them; the app's one
`onError` is `apiErrorHandler(domainErrors)` (renamed from `handleApiError`, now built from the
list). The rule is in `docs/http-api.md` ("Route implementation"). Statuses and codes are
unchanged, including Messaging's 404 for hidden Conversations, and `handleMessagingError`'s inline
`c.json` became `apiError`. Left over: the two answers now apply app-wide instead of to their own
router; only members and messaging code throws these errors today.

**Problem.** `features/members/http/routes.ts:281` maps `InactiveViewerError` to 401 and
rethrows anything else. `features/messaging/http/index.ts:12` does the same with
`handleMessagingError`. Error handling attached to a sub-router, which then rethrows to the
parent, is easy to miss when reading a handler.

**Do.** Choose one approach and document it in `docs/http-api.md`:
- **Preferred:** services return results, e.g. `{ status: "inactive-user" }`, which the handler
  maps with the A3 helpers. This is what posts and events already do with their
  `PostWriteResult` and `EventResult`.
- **Or:** `handleApiError` in `core/http/router.ts` maps known domain error classes. Register them
  explicitly; don't use `instanceof` chains spread across features.

Watch out: messaging deliberately answers 404 for a conversation the caller may not see (see
`MessagingAccessError`). Keep that.

### A7. One convention for service dependencies (done)

**Status.** Done for the services the A1 handlers call. Left over: the core helpers they call
(`core/notifications`, `core/preferences`) keep positional arguments.

Step 3 is done too. `createHost` builds `connectBroker` from `REDIS_URL` (`null` when unset) and
passes it to outbox delivery (`startDelivery(deps)`, `ActivityDeliveryDeps`) and, through
`ApiHost.connectBroker`, to the realtime router; without it, no delivery starts and the stream
answers 204. Each stream and each dispatch opens its own connection. `createAuth` takes one
`mailer` (`AuthMailer` from `core/email`) in place of its lazy imports and `sendTwoFactorOtp`;
the host, the CLI and Better Auth's schema config pass `authMailer`, tests `createTestMailer()`
(`test/mailer.ts`). `createHost` accepts `connectBroker` and `mailer` overrides for tests
(`api/host.test.ts`). Left over: the "realtime enabled" checks in `core/realtime/outbox.ts` and
the features still read `REDIS_URL` from config; they decide whether to queue, not how to connect.

**Context.** How dependencies reach the code is sound and should stay:
- **Long-lived services** (`auth`, `database`, `scheduleDelivery`) are built once in the entry
  points.
- **Request scope** (`resolveRequest`) goes through Hono's typed `c.var`, which is Hono's
  documented approach.
- **Services take `database` as an argument instead of importing a global.** This lets them run
  on a transaction (the authorization rechecks depend on it), and lets `test/api.ts` build the
  real API on a throwaway database. **Don't replace it with a global `db`.**

**Problem 1: argument order varies**, which makes it feel like the database is "passed all over
the place":
- `listOwnDrafts(database, withAccess)` and `markPostRead(database, userId, postId)` put
  dependencies first;
- `listNewsFeed(input, database, withAccess)` puts the input first;
- `leaveGroupConversation(conversationId, context)` puts the context last;
- `activateUserCommand(context, userId)` puts the context first.

**Problem 2: half the dependencies are injected, half are global.** The database and auth are
injected. Config (`getEnv()`, read in about 15 places), the Redis broker (`connectActivityBroker`
in `core/realtime/broker.ts` reads env itself), email (lazy-imported inside
`core/auth/create-auth.ts`) and the logger are reached globally. A reader can't tell which rule
applies where, and tests can swap the database but not Redis or email.

**Do.**
1. Every exported service or command function takes `(deps, input)`:
   - `deps` is the feature's access object from A1, e.g. `{ database, actor, authorize }`, or
     `database` alone for functions that need no actor.
   - `input` is the operation's arguments, as one object when there is more than one.

   Apply it when touching each feature's handlers for A1. A codemod isn't needed: the changes
   stay inside each feature.
2. Write the rule for global versus injected in `docs/codebase-structure.md`:
   - infrastructure with state or side effects (database, auth, Redis broker, mail sender)
     comes through the host;
   - read-only config (`getEnv()`) and the logger may be global.
3. Move the Redis broker and the mail sender behind the host (`ApiHost`, see A5) when someone
   next changes them. Don't do it as part of this PR, and don't inject `getEnv()` everywhere.

**Done when** the convention is documented and the A1 handlers call services as
`(deps, input)`.

### A8. Remove leftover Next.js references (done)

**Status.** Done as listed. The web architecture test "never imports Next.js or carries its module
directives" was deleted whole, including its `"use client"`/`"use server"` directive check.
Left over, outside the item's list: `.gitignore` still ignores `/out/` (Next's static export
directory, now without a heading) and `next-env.d.ts`.

These are small and safe to do before merge.

- `.gitignore` lines 18–19 (`# next.js`, `/.next/`) and the two `**/.next` excludes in
  `csk-hub.code-workspace`: delete them.
- `apps/api/src/core/http/middleware/body-limit.ts` explains the 1 MiB body limit as "Next's default limit on a
  Server Action's body", and `apps/api/src/api/app.test.ts:223` is named "…, as Server Actions
  did". Keep the value, but explain it on its own terms: the largest body any operation needs,
  with headroom.
- `apps/api/src/api/standalone.test.ts` ("bundles without Next.js") and the bans in the
  architecture tests (`apps/web/architecture.test.ts:52-55`, which bans `next`, `server-only`
  and `@tanstack/react-form-nextjs`) guard a migration that is finished. `next` can't come back
  without a `package.json` change that review would catch, so delete these guards.
- **Keep** the `next-intl`/`use-intl` boundary rules in `apps/api/architecture.test.ts:58`,
  `apps/web/architecture.test.ts:115` and `packages/shared/architecture.test.ts:70`. They
  enforce where translation code may live, not the migration; only remove `next-intl` from the
  regexes.

### A9. Request logging and request IDs in the API (done)

**Status.** Done; described in `docs/http-api.md` ("Request logs"). `requestId()` and
`core/http/middleware/access-log.ts` are the first `use()` in `createApi`; `ApiEnv` now includes
`RequestIdVariables`. The log's `route` is the matched pattern; an unknown path logs the prefix
middleware it fell through (`/api/v1/*` or `/*`). Responses with `text/event-stream` are not
logged. Behaviour change: responses now carry `X-Request-Id` (taken from a well-formed request
header, else a UUID). Left over: Better Auth's own responses (`/api/auth/*` and the OAuth
discovery document) are new `Response` objects, so they don't carry the header, though they are
logged with an ID. The contract is unchanged.

**Problem.** Next.js and Vercel used to log each request. The standalone Bun server
(`api/server.ts`) and the Caddyfile (`deploy/Caddyfile` has no `log` directive) log nothing per
request. `handleApiError` (`core/http/router.ts`) logs `api.unhandled_error` with only the path,
so a failure can't be tied to the request that caused it.

**Do.**
- Add Hono's `requestId()` middleware (`hono/request-id`) and a small `core/http/middleware/access-log.ts`.
  It logs `api.request` through the shared logger (`@csk-hub/shared/core/logging`) with the
  request ID, method, route path, status and duration.
- Mount both first in `createApi`.
- Include the request ID in `api.unhandled_error`.
- Don't log query strings or bodies: they can carry tokens (password reset, OAuth).
- Skip `/api/realtime/events`, or log it only when the stream closes, so a long-lived stream
  isn't logged as one slow request.
- Vercel keeps its own request logs; the middleware is harmless there.

---

## Part B: web routing and plumbing (straight after merge)

Paths are relative to `apps/web/src`. Do B1 and B2 together, or B1 first. B3 and B4 are
independent.

### B1. Move to TanStack Router file-based routing

**Problem.** The route tree is built by hand:
- `app/routes/*.ts` holds route factories that take a parent (`postRoutes(parent)`);
- `app/routes/lazy-screen.ts` has the `withLazyScreen` wrapper;
- route files use `createElement` wrappers only to pass params into screens, e.g.
  `function PostPage() { const { postId } = postRoute.useParams(); return createElement(PostScreen, { postId }) }`;
- `app/routes/index.ts` spreads all the factories together;
- `core/auth/route-access.ts` decides access by matching path strings against `PUBLIC_PATHS`
  and `AUTH_ENTRY_PATHS`.

To find a page you need four files.

**Do.**
1. Add `@tanstack/router-plugin` (its version must match `@tanstack/react-router` 1.170.x).
   Register `tanstackRouter({ target: "react", autoCodeSplitting: true })` in `vite.config.ts`
   **before** `react()`. Commit the generated `routeTree.gen.ts`, as with the API client.
2. Create `app/routes/` (or `src/routes/`; record the choice in `apps/web/src/app/README.md`)
   with:
   - `__root.tsx`: `createRootRouteWithContext<RouterContext>()`, the canonical-locale redirect,
     and loading the session (now in `app/AppLayouts.tsx`, the `rootRoute.beforeLoad`).
   - `_public.tsx`: the public layout. Its `beforeLoad` redirects signed-in users away from
     sign-in pages. This replaces `AUTH_ENTRY_PATHS`, the `sig` OAuth exception and the
     reset-token rule in `route-access.ts`.
   - `_app.tsx`: the signed-in shell (`AppLayout`). Its `beforeLoad` redirects signed-out users
     to `loginPath(location.href)`.
   - `_app/admin/route.tsx`: its `beforeLoad` throws the forbidden not-found for non-Admins
     (now `appPages.beforeLoad` with `FORBIDDEN`).
   - One file per page, e.g. `_app/news/$postId.tsx` with `params: { parse }` (replacing
     `requireUuid`), the `loader` (calling `load(...)` from `app/pages.ts`) and the component,
     which reads `Route.useParams()` and renders the feature screen.
3. Delete `app/routes/lazy-screen.ts`, `app/routes/index.ts`, the factories, and the path tables
   in `route-access.ts`. Keep `canonicalPathname`.
4. Keep `app/pages.ts` (`load`, `requireCapability`). The loaders still use it.

**Must keep the same behaviour** (the e2e suite covers it):
- URLs: the old-to-new route map is in the PR #199 description;
- locale-prefix redirects;
- a refused Admin page renders inside the shell;
- an unknown path renders "Page not found" inside the shell (the `$` splat in `AppRouter.tsx`);
- pending components and skeletons per page;
- preloading on intent;
- `scrollRestoration`.

### B2. Remove the Next.js layer: typed links, navigation and search

**Problem.** `core/navigation/Routing.tsx` copies Next.js APIs on top of TanStack Router:
- `<Link href>` (50 uses), which splits a string into `to`, `search` and `hash`;
- `useAppRouter()` with `push`, `replace`, `back`, `refresh`, `sessionChanged` and
  `reauthenticate` (26 uses);
- `usePathname()` and `useSearchParams()`.

In `app/AppRouter.tsx`, `parseSearch` and `stringifySearch` keep every search value as a string.
`routeSearch` in `app/routes/lazy-screen.ts` is an identity function. Features parse search by
hand: `newsSearch` (`features/posts/queries.ts:30`), `yearSearch`
(`features/org-structure/queries.ts:70`), `beforeSequence` (`features/messaging/queries.ts:32`),
and the directory search in `features/members`. Screens read raw values with
`useSearchParams().get("year")`.

The result: no link, param or search value is type-checked, which is TanStack Router's main
benefit. A broken link still compiles.

**Do.**
- Use TanStack's `Link`, e.g. `<Link to="/news/$postId" params={{ postId }}>`, and
  `useNavigate()`/`router.navigate({ to, params, search })`.
- Give each route a zod `validateSearch` and read values with `Route.useSearch()`. Move the
  per-feature search parsers into those schemas. Keep the same tolerance: malformed values are
  ignored, not errors.
- Remove the custom `parseSearch` and `stringifySearch`, or narrow them to what still needs
  them: the OAuth flow's signed query with repeated keys (`sig`), see
  `core/auth/oauth/continuation.ts`. Test the OAuth consent flow end to end.
- Keep `sessionChanged` and `reauthenticate` (they are app logic, not Next.js copies), but move
  them out of `Routing.tsx` (see B3).
- Delete `Link`, `useAppRouter`, `usePathname`, `useSearchParams` and `useSearchString` from
  `Routing.tsx` once nothing uses them. Replace `refresh` per C1.
- Files using `useSearchParams()` today:
  - `features/org-structure/ui/committees/CommitteesScreen.tsx`
  - `features/org-structure/ui/positions/BoardScreen.tsx`
  - `features/members/directory-screen.tsx`
  - `features/account/activation/activation-form.tsx`
  - `features/account/password-reset/password-reset.tsx`
  - `features/account/two-factor/use-two-factor-form.ts`
  - `features/account/login/login-form.tsx`
  - `features/events/ui/schedule/RehearsalScheduleScreen.tsx`
  - `features/events/ui/list/EventsScreen.tsx`
  - `features/events/calendar/UpcomingEventsScreen.tsx`
  - `core/realtime/ActivityConnection.tsx`

**Until B2 lands:** add a note to `apps/web/src/app/README.md` that `Link href` and
`useAppRouter` are transitional, so no new code builds on them.

### B3. Put the session-change wiring in one module

**Status.** The `resolveInitialLocale` part is done (see below); the session-sync module is not.

**Problem.** What happens when the signed-in identity changes is spread over four files:
- `app/main.tsx`:
  - `onUnauthenticated` (line 27) refers to `router`, which is declared later (line 32);
  - it sets up a `BroadcastChannel` for other tabs (line 31);
  - it registers the 401 interceptor.
- `app/query-client.ts`: `QueryCache.onSuccess` drops every query when `sessionScope` changes.
  Its `MutationCache.onError` (line 25) never runs today, because there are no mutations
  (see C1).
- `app/AppRouter.tsx`: `reauthenticate`/`recover`/`sessionChanged`.
- `core/navigation/Routing.tsx`: `refreshReads`, and `useAppRouter().sessionChanged`.

**Do.**
- Create `core/auth/session-sync.ts` that owns all of it: reauthenticate on 401, drop cached
  reads when the scope changes, the broadcast to other tabs, and `sessionChanged` after sign-in
  or sign-out.
- Keep the 401 handling in one place: either the fetch interceptor (`core/api-client/browser.ts`)
  or the Query and Mutation caches, not both.
- `main.tsx` should then just create the clients, call one `connectSessionSync(...)`, resolve
  the locale and render.

**Also simplify `resolveInitialLocale`** in `main.tsx` (done: it reads the cookie once, and
`loadSavedLocale` requests the session and the capabilities at the same time; a failed or 401
capabilities read means no saved locale). It read the locale cookie three times,
once after each `await`, only in case another tab changes the language during start-up. That is
unlikely, and harmless if it happens (the saved locale would overwrite that choice), so it isn't
worth the extra code. Read the cookie once:

```ts
async function resolveInitialLocale() {
  const browserChoice = readBrowserLocaleCookie()
  if (browserChoice) return browserChoice
  const saved = await loadSavedLocale() // session + capabilities; null when signed out
  if (saved) writeBrowserLocaleCookie(saved)
  return saved ?? defaultLocale
}
```

`loadSavedLocale` holds the current session-then-capabilities steps (`retry: false`, and
`networkMode: "always"` for capabilities, as now).

### B4. Split `app/AppLayouts.tsx`

**Problem.** One file holds:
- the root route and its access check;
- the public and signed-in layouts;
- every error screen (not found, forbidden, failed, pending);
- the realtime `affectedReads` table, which knows the query keys of every feature.

**Do.** Split it into:
- `app/layouts/` (or the `_app.tsx` and `_public.tsx` route files after B1);
- `app/error-screens.tsx`;
- `app/realtime-reads.ts`, which holds `affectedReads`.

### B5. Configure the generated API client once

**Problem.** Features pass `{ client }` (`browserApiClient`) on every SDK call, 77 times, and
convert date strings by hand (`published()` in `features/posts/queries.ts`, plus
`savedAt: new Date(...)`, `sentAt: new Date(...)` and similar).

**Do.**
- Configure the generated default client once at start-up
  (`client.setConfig({ baseUrl: "", credentials: "same-origin", cache: "no-store" })` from
  `@csk-hub/api-client`, or Hey API's `runtimeConfigPath`) and stop passing `client`. Keep the
  401 interceptor on that client.
- **Optional:** add Hey API's `@hey-api/transformers` plugin with `dates: true` in
  `tools/openapi-client/openapi-ts.config.ts`. It turns `format: date-time` fields into `Date`
  in the SDK responses, so the hand-written mappers can go. This changes the response types every
  screen sees, so do it as its own PR and run the typecheck.

### B6. Rename the locale cookie from `NEXT_LOCALE` to `LOCALE`

**Problem.** The browser's language choice is still stored in a cookie named `NEXT_LOCALE`, which
next-intl used. Nothing in the app is Next.js any more, so the name is misleading.

**Where the name appears:**
- `apps/web/src/core/i18n/locale-cookie.ts`: `localeCookie.name`. This is the only place code
  reads or writes the cookie.
- `apps/web/src/core/i18n/README.md`, lines 10 and 21.
- `e2e/locale.e2e.ts` (several places) and `e2e/support.ts:22`.
- `docs/adr/0004-member-locale-default-with-browser-overrides.md`, line 4. Changing the name
  doesn't change the decision, so updating the wording here is enough. Follow `CONTRIBUTING.md`
  on editing a merged ADR.

The API doesn't read this cookie. Better Auth's `i18n` plugin in
`apps/api/src/core/auth/auth-plugins.ts` has no cookie configured. Confirm it doesn't fall back
to a cookie by default before you finish.

**Do.**
1. Change `localeCookie.name` to `"LOCALE"`. Update the README, the e2e tests and the ADR
   wording.
2. **Keep each browser's existing choice.** Browsers that already chose a language have
   `NEXT_LOCALE` set. Without a fallback, each of them loses its choice once and falls back to
   the Member's saved locale. In `readBrowserLocaleCookie`:
   - read `LOCALE` first;
   - if it is missing and `NEXT_LOCALE` holds a valid locale, write that value to `LOCALE`,
     delete `NEXT_LOCALE` (set it with `max-age=0`, `path=/`), and return the value.

   Mark the fallback with a comment saying it can be removed once old cookies have expired. The
   cookie lasts a year (`maxAge` in `locale-cookie.ts`).
3. Add a unit test for the fallback next to `locales.test.ts`, and an e2e case in
   `e2e/locale.e2e.ts`: a browser with only `NEXT_LOCALE=de` starts in German and ends up with
   only `LOCALE=de`.

**Done when** `git grep NEXT_LOCALE` only finds the fallback and its tests.

### B7. Breadcrumbs and page titles from the route tree (after B1)

**Problem 1: breadcrumbs keep a second copy of the route tree.**
`core/navigation/route-hierarchy.ts` declares its own route IDs (`MenuRouteId`) and a parent
map (`ROUTE_PARENTS`), and `core/navigation/PageBreadcrumb.tsx` turns them into links through
`ROUTES`. That repeats the hierarchy the URLs already express: `/admin/events/locations` sits
under `/admin/events`. 21 screens render `<PageBreadcrumb route=… current=…>`.

**Problem 2: page titles are set in effects.** 30 screens call `usePageTitle(...)`
(`core/navigation/page-title.ts`), which writes `document.title` in a `useEffect`.

**Do.**
- **Breadcrumbs.** Give each route a crumb, either `staticData: { crumb: "routes.news" }` (a
  `Navigation` message key) or, for dynamic pages such as a Post, a crumb returned from the
  loader. Render the breadcrumb once in the layout from `useMatches()`. Delete
  `route-hierarchy.ts` and the `route` prop.
- **Check first:** whether any breadcrumb parent differs from the URL parent. Today they all
  seem to match, e.g. `eventsNew` → `eventsManage` → `events`. If one differs, give that route
  an explicit parent crumb.
- **Titles.** Use the route's `head: () => ({ meta: [{ title }] })` option, and render
  `<HeadContent />` in the root route. Delete `usePageTitle`.
- **Caveat: titles and crumbs are translated, and `head` and `staticData` can't use hooks.**
  Either put a translator in the router context (use-intl's `createTranslator` with the active
  messages, updated when the locale changes), or store message keys and translate where they
  are rendered. Choose one approach for both titles and crumbs.
- Keep the title format `Page · CSK Hub` (`app.name`).

### B8. Shrink `ROUTES` to the URLs the server builds (after B2)

**Problem.** `packages/shared/src/core/navigation/site.ts` lists every page path as a string.
After B2 the web app links with typed `to` and no longer needs these strings. But the API still
builds some URLs:
- the account emails and the admin CLI (`apps/api/src/features/user-management/invite-user.ts`,
  `apps/api/src/cli/admin.ts`): login, activation, password reset;
- notification links (`conversationPath` in messaging, `"/"` in broadcasts).

**Do.** Reduce `ROUTES` to the paths the server uses, and say so in its comment: "URLs the
server sends to people (email, push, CLI)". Remove what is left of `ROUTES` from the web app.
Keep `navigation-utils` helpers such as `loginPath` only where the server or the guards need
them.

---

## Part C: feature code, adopting native APIs

Do each item in one feature first, review the pattern, then roll it out. Record the pattern in
`docs/code-style.md` or `apps/web/src/app/README.md`.

### C1. TanStack Query mutations for writes (biggest win)

**Problem.** No feature uses `useMutation` (0 uses). Writes go through `useActionState` (13
files) and `useTransition` with `startTransition(async …)` (about 20 sites). Then:
- **Success is handled in effects.** For example, `features/messaging/ui/conversation/message-composer.tsx:28-39`
  runs a `useEffect` when `state.status === "success"` that navigates, invalidates and scrolls.
  The same shape appears in `leave-group-dialog.tsx:27`, `org-structure/ui/gig-groups/LineUp.tsx:71`,
  `user-management/add/AddUserForm.tsx:19` and `account/activation/activation-form.tsx:20`.
- **`router.refresh()` reloads everything.** It copies Next.js and invalidates every cached read
  except the session. It is called from 7 places:
  - `features/user-management/UserActions.tsx:159`
  - `features/user-management/add/AddUserForm.tsx:21`
  - `features/user-management/import/ImportUsersDialog.tsx:103`
  - `features/account/settings/security/password/password-settings.tsx:38`
  - `features/account/settings/security/two-factor/use-two-factor-settings.ts:33`, `:69` and `:90`
- **Dead code.** `MutationCache.onError` in `app/query-client.ts` never runs.

**Do.**
1. Next to each feature's `queries.ts`, add a `mutations.ts` that exports `mutationOptions(...)`
   per command, or small `useXMutation` hooks. In each:
   - `mutationFn` calls the generated SDK. Throw on failure, using the same error mapping
     `sendCommand` does today (`core/api-client/command.ts`).
   - `onSuccess` invalidates only the keys that feature owns, e.g.
     `[usersQueryKey]` instead of `refresh()`.
2. Move side effects from `useEffect` watchers into `onSuccess` and `onError`, at the hook or at
   the `mutate(...)` call.
3. Rebuild `useCommandAction` on `useMutation`, or replace it. Keep the `CommandState` and error
   kind contract the dialogs use (`shared/forms/command-state.ts`, `shared/forms/CommandDialog.tsx`),
   so the UI doesn't change.
4. Delete `refreshReads` and `useAppRouter().refresh` once they are unused.

**Start with** `user-management` (it uses `refresh()` in three places) or messaging's
`message-composer.tsx` (it has the effect-based success handling).

**Watch out.**
- Messaging sends an idempotency key. After success, and after an
  `idempotency-key-reused` error, the composer rotates the key (`nextMessageIdempotencyKey`).
  Keep that, now in `onSuccess`/`onError`.
- `useCommandAction` deliberately doesn't wait for invalidation before reporting success,
  because refreshed reads can unmount the dialog that ran the command. Keep that.
- `useOptimistic` in `events/ui/schedule/ScheduledRehearsals.tsx` can stay, or move to
  `onMutate`.

### C2. TanStack Form for command dialogs (follows C1)

**Problem.** There are 30 `send*(formData: FormData)` functions that build request bodies from
the `name` attributes of inputs:
- `features/org-structure/ui/commands.ts` (21)
- `features/posts/compose/submit.ts` (3)
- `features/events/ui/editor/form-input.ts` (3)
- `features/events/ui/commands.ts`
- `features/events/ui/event-commands.ts`
- `features/user-management/UserActions.tsx`

Values are cast, e.g. `text(formData, "voice") as VoiceDivision`, in
`org-structure/ui/commands.ts`, `events/ui/event-commands.ts` and
`events/calendar/ResponseBar.tsx`. Field names are plain strings repeated in the dialog and in
the sender. A renamed input still compiles, and fails at runtime with `VALIDATION_FAILED`.

There are two form styles today. The account forms (`features/account/login/login-form.tsx`,
`password-reset/*`, `settings/security/password/password-settings.tsx`) already use `useForm`
from `@tanstack/react-form`.

**Do.**
- Convert command dialogs to `useForm` with typed `defaultValues`. `onSubmit` passes the typed
  `value` to the C1 mutation, so the generated SDK body types reach all the way to the input.
- Use the shared field components in `shared/forms/fields.tsx`, and adapt them if they assume
  uncontrolled named inputs.
- Delete `core/api-client/form.ts` (`formValue`, `formText`, `formValues`, `formFlag`) when
  nothing uses it.
- In `docs/code-style.md`, record that new forms use TanStack Form.

### C3. `useBlocker` for unsaved forms (needs a product decision)

**Problem.** `shared/hooks/use-unsaved-form.ts` only warns on `beforeunload` (tab close or
reload). If someone is editing a Post and clicks a navigation link, they get no warning. The
draft does survive in `sessionStorage`. The comment at line 65 mentions "hydration", which is
left over from Next.js; there is no server render now.

**Do (if the maintainer wants in-app warnings).**
- Use TanStack Router's
  `useBlocker({ shouldBlockFn: () => hasCopy && !saving, enableBeforeUnload: … })` in place of
  the manual `beforeunload` listener.
- Keep the `sessionStorage` copy and its versioning as they are.
- Fix the stale comment regardless.

The hook is used through `core/auth/use-user-unsaved-form.ts`, by
`features/posts/compose/use-unsaved-post.ts` and `features/events/ui/editor/EventForm.tsx`.

### C4. Validate route params through the schema

**Problem.** Two handlers read params by hand:
- `features/messaging/http/context.ts:14-18` (`conversationId(c)`) reads `c.req.param()` and
  checks it with a hand-written UUID regex, although `conversationParams` declares
  `z.string()`.
- `features/events/http/calendar.ts:156` reads `c.req.param("eventId")`.

**Do.**
- Declare `z.uuid()` in the params schemas and read `c.req.valid("param")`.
- **Keep messaging's 404** for a malformed ID. The default hook answers 400, so either keep the
  404 mapping in the handler, or give that router a custom `defaultHook` that turns a param
  failure into 404. Don't change the contract unknowingly: run `api:check`.

### C5. (Optional) Hono `streamSSE` for the activity stream

**Problem.** `core/realtime/stream.ts` builds the event stream by hand: `formatFrame`, a
`TextEncoder`, a `ReadableStream` controller, abort listeners and a byte-size high-water mark.

**Do.** Consider rewriting it with `streamSSE` from `hono/streaming`:
- `stream.writeSSE({ event, id, retry, data })` for frames;
- `stream.write(": heartbeat\n\n")` for the heartbeat;
- `stream.onAbort` for disconnects.

**Watch out.**
- The current code stops a slow client when `controller.desiredSize < -64_000`. With
  `streamSSE`, each write waits for the client instead, so a slow client stalls the loop rather
  than being dropped. Decide which you want.
- `unavailableStream()` must still return a valid stream with `retry: 5000`, not an error
  status: a non-200 can permanently close the browser's EventSource.
- Keep the headers, especially `X-Accel-Buffering: no` and `no-transform`.
- Only do this with e2e coverage of reconnects and shutdown. It is not urgent.

### C6. Remove manual memoization now that the React Compiler is on

**Problem.** `apps/web/vite.config.ts` enables the React Compiler (`reactCompilerPreset()`),
which memoizes components and hooks automatically. Yet 21 `useCallback`/`useMemo` calls remain
outside the generated shadcn components (`shared/ui/base/**`, which you should leave alone):
- `core/api-client/command.ts`
- `core/i18n/I18nProvider.tsx`
- `core/navigation/Routing.tsx`
- `features/account/settings/notifications/push-notification-settings.tsx`
- `features/account/settings/security/sessions/sessions-settings.tsx`
- `features/messaging/ui/inbox/member-combobox.tsx`
- `features/posts/compose/use-unsaved-post.ts`
- `features/user-management/UserList.tsx`
- `shared/hooks/use-unsaved-form.ts`

Some comments exist only because of manual memoization, e.g. in `useCommandAction`: "Pass
options that keep their identity across renders, such as module constants".

**Do.**
- Remove them one file at a time, along with those comments.
- Where a value feeds an effect's dependencies (`use-unsaved-form.ts` relies on stable
  `saving`/`saveFailed`), check the behaviour with that file's tests before and after.
- If the compiler skips a file (it bails out on code that breaks the rules of React), fix the
  cause instead of keeping the manual memo.
- Files that C1 or B2 rewrite anyway (`command.ts`, `Routing.tsx`) can be left to those items.
- Record in `docs/code-style.md`: no manual `useMemo`/`useCallback` unless a measured problem
  needs it.

### C7. Theme: avoid the wrong-theme flash and drop the Next.js theme library

**Problem.**
- `@wrksz/themes` (used in `app/main.tsx` and `core/theme/ThemeSwitch.tsx`/`ThemeButtons.tsx`)
  describes itself as "theme management library for Next.js", with `next` as an optional peer
  dependency. Its main job in Next.js is the script it injects before first paint.
- In this SPA, `apps/web/index.html` has no such script. The `.dark` class (`globals.css`,
  `@custom-variant dark (&:is(.dark *))`) is only applied once React renders, and `main.tsx`
  awaits the session and locale before rendering.
- So a user who chose dark mode while their OS is light **probably** sees a light page on every
  load. **Confirm in a browser first**: choose dark with the OS in light mode, then reload with
  network throttling.

**Do (if confirmed).**
- Add a small inline script in `<head>` of `index.html` that reads the stored choice (the same
  storage key the library uses today, so existing choices carry over) and sets the `dark` class
  and `color-scheme` before first paint, falling back to `prefers-color-scheme` for "system".
- Then either keep the library for the hook, or replace it with a ~30-line
  `core/theme/use-theme.ts` that does the same:
  - read and write the stored choice;
  - follow the system setting with `matchMedia`;
  - sync between tabs with the `storage` event.

  Prefer replacing it: it is a Next.js library, and the app needs very little of it.
- Keep `ThemeSwitch`/`ThemeButtons` as they look and behave now.

### C8. Messaging: load older messages in place (product decision)

**Problem.** A Conversation pages back through history with `?before=<sequence>`:
- `app/routes/messaging.ts:18` loads `conversationQuery(conversationId, beforeSequence(search))`;
- `features/messaging/ui/conversation/screen.tsx:83` links to the older page.

Each step loads a new route and replaces the message list, the way a server-rendered page
pages.

**Do (if the maintainer wants it).**
- Make the conversation a `useSuspenseInfiniteQuery` with `getPreviousPageParam` from
  `nextBeforeSequence`, so "Show older" adds messages above the current ones and keeps the
  scroll position.
- Realtime invalidation (`conversationsQueryKey`) must refetch the newest page without
  discarding loaded older pages. Check `refetchPage`/`maxPages` behaviour in TanStack Query v5.
- The read marker (`ReadMarker.tsx`, `readToken`) must still mark the newest message.
- Remove `beforeSequence` and the `?before=` search param.
- This changes behaviour: the URL no longer records how far back you are.

---

## Part D: considered and rejected (don't redo)

- **`hono/csrf` instead of the custom Origin check.** Hono's `csrf` only checks form-style
  content types (and `Sec-Fetch-Site` in newer versions), leaving JSON requests to CORS. The
  custom check rejects any unsafe request whose Origin isn't the Hub, which is stricter. Keep it
  and just move it (A4).
- **Hey API's `@tanstack/react-query` plugin.** The hand-written `queries.ts` files convert
  dates and nest query keys (`["posts", "feed", …]`) so one invalidation covers a whole feature,
  and realtime invalidates by those prefixes (`affectedReads`). Generated query options would
  work against that. At most, adopt the transformers plugin (B5).
- **Data loading.** Already idiomatic: route loaders prefill with `ensureQueryData` and screens
  use `useSuspenseQuery` (about 60 uses). Don't change it.
- **Vite configuration.** It is clean, and the `csk-hub:web-only` plugin that blocks server-only
  imports from the browser bundle is good. The service worker (`public/service-worker.js`,
  36 lines) isn't worth running through the bundler.
- **i18n.** `use-intl` with typed messages (`core/i18n/use-intl.d.ts`) and locale catalogues
  loaded on demand is already idiomatic. Only the cookie name changes (B6).
- **Hono RPC (`hc`) instead of the OpenAPI contract.** The contract-first approach with a
  generated SDK and `api:check` is the right choice here. Keep it.
