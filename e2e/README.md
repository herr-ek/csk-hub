# Browser journeys

Playwright journeys against the real API and web app. Always start them through `bun run e2e`,
which seeds the Users they sign in as; never run `playwright test` directly.

```bash
docker compose -f deploy/compose.dev.yml up -d   # PostgreSQL and Redis
bun --env-file=.env run e2e                      # API + Vite dev server on a disposable database
bun --env-file=.env run e2e shell                # only the files matching "shell"
bun --env-file=.env run e2e --headed             # any other Playwright argument passes through

deploy/local-stack.sh up                         # the Compose stack (see deploy/README.md)
bun run e2e --stack                              # the same journeys through the stack's origin
```

**Dev mode** creates and migrates a throwaway database beside `POSTGRES_URL`, seeds the fixture
Users, starts the API and Vite on ports of their own (`E2E_PORT`, default 3200, and the port
after it), so the journeys run beside `bun run dev`, and drops the database at the end. It needs
`POSTGRES_URL` and `BETTER_AUTH_SECRET` from the env file; with `REDIS_URL` set, the API gets a
Redis key prefix of its own.

**Stack mode** (`--stack`) reads `deploy/local.env` (or `STACK_ENV`), seeds the fixture Users
into the stack's own database, which `compose.local.yml` publishes on 127.0.0.1, and opens the
stack's HTTPS origin. Each run seeds fresh addresses, but a freshly reset stack is the reliable
start: journeys may expect to see only their own Users. Sign-in rate limits stay on in the stack,
so `submitLogin` waits out a 429.

`bun run pr:full` runs these journeys after the regular repository checks and requires local PostgreSQL and Redis.

## Files

| File | Holds |
| --- | --- |
| `run.ts` | The runner: target database, seeding, then Playwright. |
| `fixtures.ts` | Ports, origin and the `E2EFixtures` type: who is seeded. |
| `support.ts` | Helpers journeys share: `fixtures`, `signIn`, `submitLogin`, `submitRateLimited`, `chooseLocale`, `sql`, `storeEmailToken`, `primaryNavigation`, `skeletons`. |
| `totp.ts` | Authenticator-app codes for the two-factor fixture. |
| `*.e2e.ts` | The journeys, one file per area. |
| `../playwright.config.ts` | Browser, timeouts, and the dev-mode web servers. |

## Adding a journey

Add `<area>.e2e.ts` next to the others. A feature ticket adds a happy path plus a relevant
invalid, expired or denied path, and localized navigation or direct links where they apply.

- Sign in with `signIn(page, fixtures.alto)`; it chooses English, so match English copy. Use
  `chooseLocale` before opening a public page signed out.
- A User the journey changes (password, role, deactivation, locale) gets a fixture of its own:
  add it to `E2EFixtures` and seed it in `run.ts`. Journeys run in one worker, file by file, and
  share the seeded Users.
- Stand in for another Admin or an emailed link with `sql` and `storeEmailToken`, against the
  journey database. Compare times with the database clock (`now()`), not the test machine's.
- Assert what a member sees through roles and names (`getByRole`, `getByLabel`), and the API's
  answers only where the journey is about them.
- Extend `navigation.e2e.ts` when the area is a navigation destination. Journeys cover
  cached visits between the member directory and a profile and between Home and News.
  Real-time journeys need Redis (`REDIS_URL`) in dev mode. In the Posts and Events journeys,
  publishing refreshes Home. The independent delivery journey queues an outbox row with `sql`,
  so the API's worker must find it without a request.

`e2e/.results` keeps traces of failed journeys (`bunx playwright show-trace <trace.zip>`).
