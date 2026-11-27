# CSK Hub

CSK Hub is the internal web application for Chalmers Sångkör. It is intended to
be the organisation's digital hub for members, choirs, rehearsals, events, and
gigs.

See [CONTRIBUTING.md](CONTRIBUTING.md) for contribution guidance and how we use ADRs.

## Current status

The project provides authentication and account management, shared member
profiles and a searchable member directory. Choir and Group structure is modelled
in the database; its management screens, rehearsals, events and gigs are still
under development.

Implemented User workflows include:

- email- and username-based password sign-in
- passkey sign-in and passkey management
- two-factor authentication with TOTP, email OTP, and backup codes
- account activation and password reset
- profile username, password, passkey, two-factor, and session settings
- authenticated and admin-only route protection
- shared profiles with Choirs, Sections, Groups, Positions and Voice capabilities
- self-reported Voice capabilities edited on a dedicated profile page
- a searchable, paginated member directory

## Stack

- [Next.js](https://nextjs.org/) 16 with the App Router and React 19
- [Better Auth](https://www.better-auth.com/) for authentication
- [Drizzle ORM](https://orm.drizzle.team/) with PostgreSQL
- [Bun](https://bun.sh/) for scripts and tests
- TypeScript, Tailwind CSS, and Biome

## Migration in progress

The Hub is moving from Next.js to a Hono API and a Vite app. The repository is a Bun workspace
(`apps/api`, `apps/web`, `packages/shared`; see
[codebase structure](docs/codebase-structure.md#workspace-packages)). The API runs on its own
(`bun run --cwd apps/api dev`, port 3101); there is no web app to start yet.

## Local development

Live Conversations, unread badges and notification fallback use optional standard
SSE/Redis infrastructure. See [real-time setup](apps/api/src/core/realtime/README.md) for Redis
configuration and delivery.

Prerequisites: [Bun](https://bun.sh/), Docker, and OpenSSL.

1. Install dependencies:

   ```bash
   bun install
   ```

2. Create the local environment file and generate an auth secret:

   ```bash
   cp .env.example .env
   openssl rand -base64 32
   ```

   Put the generated value in `BETTER_AUTH_SECRET`. `POSTGRES_URL` already
   points at the PostgreSQL container defined in `docker-compose.yml`, and
   `EMAIL_MODE=log` writes auth emails to the server log during local
   development. Leave `POSTGRES_URL_PROD` blank unless you administer
   production.

3. Start PostgreSQL:

   ```bash
   docker compose up -d
   ```

4. Apply the existing database migrations:

   ```bash
   bun run ops migrate
   ```

5. Run the checks:

   ```bash
   bun run tst
   bun lint
   bun typecheck
   bun run api:check
   ```

   `api:check` regenerates the OpenAPI contract and the web app's API client and fails if the
   committed copies are stale; run `bun run api:generate` and commit the result after changing an
   API route.

### Local admin account

`bun run ops seed-admin` creates `admin@example.com` with a generated password that is
printed once to the terminal. `bun run ops seed-admin --prod` does the same in production,
after asking you to type `prod`.

`bun run ops seed-users` adds 100 named, verified example Users with the password `password`:
`singer-001@example.com` through `singer-100@example.com`. The first three are Admins.

The example Users are a local-development convenience only; do not use these
credentials in a deployed environment. Every seed except `seed-admin` refuses to
run against production. Change the admin password after signing in.

`bun run ops reference-data` creates the Choirs MK, DK and KK with their Sections,
Styret and the Positions; run it once after migrating (it also runs against production
with `--prod`). `bun run ops reset` starts the local database over: it erases it, migrates
it from scratch and creates the reference data.

For a populated development environment after migrating, run:

```bash
bun run ops seed-demo
```

This creates the reference data, 100 singers split evenly across the three Choirs and their
Sections, active and archived groups, dated Memberships and Position handovers, Voice
capabilities, 24 published example Posts and example Events from the coming week on. It is
safe to repeat and preserves existing credentials and edited Posts. Existing Users are
retained, so a populated database can have more than 100 Users. The individual `seed-users`, `seed-groups`, `seed-posts` and `seed-events`
commands are also available; see [local demo data](apps/api/scripts/ops/README.md#local-demo-data).

## Routes

| Route | Purpose | Access |
| --- | --- | --- |
| `/` | Authenticated home page | User |
| `/admin` | Admin surface (currently a placeholder) | Admin |
| `/admin/choirs` | Choirs and Sections: placing singers, and the balance across CSK | Admin |
| `/admin/board` | The Board's Positions by Organisational year | Admin |
| `/admin/choir-positions` | Each Choir's Positions and Föräldramötet | Admin |
| `/admin/committees` | Committees and other CSK-wide Groups, with their Helpers and members | Admin |
| `/admin/gig-groups` | Gig groups, their line-ups and Gigledare | Admin |
| `/admin/group-history/[groupId]` | One Group's past participation and corrections | Admin |
| `/me` | Own profile | Active User |
| `/me/edit` | Edit own Voice capabilities | Active User |
| `/me/settings` | Account settings | User |
| `/members` | Searchable directory of other members | Active User |
| `/members/[memberId]` | Shared profile of an active User | Active User |
| `/admin` | Administration overview | Admin |
| `/login` | Password or passkey sign-in | Public |
| `/activate` | Set the password for an activated account | Activation session |
| `/forgot-password` | Request a password reset | Public |
| `/reset-password` | Choose a new password from a reset link | Public |
| `/two-factor` | Complete two-factor verification | Public |

There is no public sign-up flow. Accounts are created by server-side or admin
workflows.

## Database and auth schema changes

Auth models live in `src/core/db/schema/auth.ts`. If the Better Auth
configuration changes, regenerate the auth schema, create a migration, and
apply it:

```bash
bun run auth:generate
bun run db:generate
bun run ops migrate
```

## Database operations

Use `bun run ops` for all database operations: migration status, migrations,
Drizzle Studio and local seeding. It targets the local database unless you pass
`--prod`. See [`apps/api/scripts/ops/README.md`](apps/api/scripts/ops/README.md) for commands and
production safeguards, and [`apps/api/src/core/db/README.md`](apps/api/src/core/db/README.md) for
how the application connects.

## Email configuration

Email delivery is controlled by `EMAIL_MODE`:

- `log` writes email contents to the server log. This is the local and preview
  default.
- `smtp` sends through Gmail SMTP. Configure `SMTP_HOST` (`smtp.gmail.com`),
  `SMTP_PORT` (`587`), `SMTP_USER`, `SMTP_PASSWORD`, and `SMTP_FROM`.

## Web Analytics

Vercel Web Analytics tracks page views through the shared root layout using
`@vercel/analytics/next`. Enable Web Analytics in the Vercel project's Analytics
tab, then deploy the app to start collecting data. No environment variables are
required. Local development uses the SDK's debug mode without sending analytics.

The proxy excludes `/_vercel/*` so analytics requests bypass authentication and
locale redirects.

## Checks and useful commands

```bash
bun run tst         # run the test suite
bun run typecheck   # TypeScript checks
bun run lint        # Biome checks
bun run build       # production build
bun run pr          # tests, lint, and build
bun run ops         # database status and guarded database operations
```

See [`GLOSSARY.md`](GLOSSARY.md) for project context and the
[contribution guide](CONTRIBUTING.md#which-guide-to-read) for the task-based index
of code conventions and module guides.
