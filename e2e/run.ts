/**
 * Runs the Playwright journeys. Always start them through here (`bun run e2e`), never with
 * `playwright test` directly: this seeds the Users the journeys sign in as.
 *
 *   bun --env-file=.env run e2e [playwright args]   API + Vite dev server on a disposable database
 *   bun run e2e --stack [playwright args]           the local Compose stack (deploy/local-stack.sh up)
 *
 * The default mode creates and migrates a throwaway database beside the local POSTGRES_URL, seeds
 * the fixture Users, starts Playwright (which starts the API and the web app on that database, on
 * E2E_PORT and E2E_API_PORT) and drops the database afterwards. It needs BETTER_AUTH_SECRET, as the
 * API does. Real-time journeys need the local Redis (REDIS_URL); they get a key prefix of their own.
 *
 * `--stack` seeds the fixture Users into the stack's own database (published on 127.0.0.1 by
 * compose.local.yml) and opens the stack's origin. Run it on a freshly reset stack: journeys may
 * expect to see only their own Users.
 */
import { randomUUID } from "node:crypto"
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { parseEnv } from "node:util"
import { Client } from "pg"
import { createAuth } from "../apps/api/src/core/auth/create-auth"
import { withReleasedClaims } from "../apps/api/src/core/auth/oauth/client-claims"
import { createDb } from "../apps/api/src/core/db/client"
import { createTestDatabase } from "../apps/api/test/database"
import { E2E_OIDC_REDIRECT_URI, E2E_PASSWORD, E2E_PORT, type E2EFixtures, type E2EUser } from "./fixtures"
import { totp } from "./totp"

const args = process.argv.slice(2)
const stack = args.includes("--stack")
const playwrightArgs = args.filter((arg) => arg !== "--stack")

type Target = {
  url: string
  origin: string
  /** The API's own BETTER_AUTH_SECRET: two-factor secrets are encrypted with it. */
  secret: string
  environment: Record<string, string | undefined>
  drop(): Promise<void>
}

async function devTarget(): Promise<Target> {
  const secret = process.env.BETTER_AUTH_SECRET
  const database = await createTestDatabase(join(import.meta.dir, "../apps/api/drizzle"))
  if (!database || !secret) {
    console.error(
      "The journeys need a reachable local PostgreSQL (POSTGRES_URL) and BETTER_AUTH_SECRET: run them as " +
        "`bun --env-file=.env run e2e` with `docker compose -f deploy/compose.dev.yml up -d` running."
    )
    await database?.drop()
    process.exit(1)
  }
  return {
    url: database.url,
    origin: `http://localhost:${E2E_PORT}`,
    secret,
    environment: {
      POSTGRES_URL: database.url,
      ...(process.env.REDIS_URL ? { REDIS_KEY_PREFIX: `csk-e2e-${randomUUID().slice(0, 8)}` } : {})
    },
    drop: () => database.drop()
  }
}

function stackTarget(): Target {
  const file = process.env.STACK_ENV ?? join(import.meta.dir, "../deploy/local.env")
  const stackEnv = parseEnv(readFileSync(file, "utf8"))
  const { DB_PORT = "5434", POSTGRES_DB = "csk_hub", POSTGRES_PASSWORD, BETTER_AUTH_URL, BETTER_AUTH_SECRET } = stackEnv
  if (!BETTER_AUTH_URL || !POSTGRES_PASSWORD || !BETTER_AUTH_SECRET) {
    throw new Error(`${file} lacks BETTER_AUTH_URL, POSTGRES_PASSWORD or BETTER_AUTH_SECRET.`)
  }
  return {
    url: `postgresql://csk_hub:${POSTGRES_PASSWORD}@127.0.0.1:${DB_PORT}/${POSTGRES_DB}?sslmode=disable`,
    origin: BETTER_AUTH_URL,
    secret: BETTER_AUTH_SECRET,
    environment: { E2E_BASE_URL: BETTER_AUTH_URL, E2E_STACK: "1" },
    drop: async () => {}
  }
}

const target = stack ? stackTarget() : await devTarget()
let exitCode = 1
try {
  const database = createDb(target.url)
  const auth = createAuth({ database, baseURL: target.origin, production: false, secret: target.secret })
  // Every run seeds fresh addresses, so a stack that ran journeys before still accepts them.
  const run = randomUUID().slice(0, 6)

  async function seed(
    name: string,
    handle: string,
    role: "user" | "admin" = "user",
    { invited = false } = {}
  ): Promise<E2EUser> {
    const username = `${handle}_${run}`
    const email = `${username}@example.test`
    // An invitation creates the User without a password; activation sets the first one.
    const password = invited ? undefined : E2E_PASSWORD
    const created = await auth.api.createUser({ body: { email, password, name, role, data: { username } } })
    if (!invited) {
      // Activated members have verified their email; the stack's production auth requires it.
      const client = new Client({ connectionString: target.url })
      await client.connect()
      await client.query(`update "user" set email_verified = true where id = $1`, [created.user.id])
      await client.end()
    }
    return { id: created.user.id, email, name, username }
  }

  async function sessionHeaders(user: E2EUser) {
    const { headers } = await auth.api.signInEmail({
      body: { email: user.email, password: E2E_PASSWORD },
      returnHeaders: true
    })
    const cookie = headers
      .getSetCookie()
      .map((value) => value.split(";")[0])
      .join("; ")
    return new Headers({ cookie })
  }

  /** Turns on an authenticator app, as the security settings do, and returns its secret. */
  async function enableTotp(user: E2EUser) {
    const headers = await sessionHeaders(user)
    const enabled = await auth.api.enableTwoFactor({ headers, body: { password: E2E_PASSWORD, method: "totp" } })
    if (enabled.method !== "totp") throw new Error("Better Auth did not enable an authenticator app.")
    const totpSecret = new URL(enabled.totpURI).searchParams.get("secret") ?? ""
    await auth.api.verifyTOTP({ headers, body: { code: totp(totpSecret) } })
    return totpSecret
  }

  const admin = await seed("Admin Ada", "admin", "admin")
  const secure = await seed("Secure Sam", "secure")
  const oidcClient = await auth.api.adminCreateOAuthClient({
    headers: await sessionHeaders(admin),
    body: {
      client_name: "Journey app",
      redirect_uris: [E2E_OIDC_REDIRECT_URI],
      token_endpoint_auth_method: "client_secret_basic",
      grant_types: ["authorization_code"],
      response_types: ["code"],
      scope: "openid profile email",
      metadata: withReleasedClaims({}, [])
    }
  })
  const fixtures: E2EFixtures = {
    alto: await seed("Alto Anna", "alto"),
    tenor: await seed("Tenor Tor", "tenor"),
    admin,
    secure: { ...secure, totpSecret: await enableTotp(secure) },
    changer: await seed("Changing Chris", "changer"),
    forgetful: await seed("Forgetful Fia", "forgetful"),
    leaving: await seed("Leaving Lea", "leaving"),
    stranded: await seed("Stranded Stig", "stranded"),
    polyglot: await seed("Polyglot Pia", "polyglot"),
    keyholder: await seed("Keyholder Kim", "keyholder"),
    invitee: await seed("Invited Ines", "invitee", "user", { invited: true }),
    writer: await seed("Writer Wilma", "writer"),
    reader: await seed("Reader Rolf", "reader"),
    author: await seed("Author Astrid", "author"),
    listener: await seed("Listener Lars", "listener"),
    organiser: await seed("Organiser Olga", "organiser"),
    singer: await seed("Singer Sixten", "singer"),
    oidcClient: { clientId: oidcClient.client_id, name: "Journey app" }
  }
  await database.$client.end()
  const fixturesFile = join(mkdtempSync(join(tmpdir(), "csk-e2e-")), "fixtures.json")
  writeFileSync(fixturesFile, JSON.stringify(fixtures))

  const child = Bun.spawn(["bunx", "playwright", "test", ...playwrightArgs], {
    stdio: ["inherit", "inherit", "inherit"],
    env: { ...process.env, ...target.environment, E2E_DATABASE_URL: target.url, E2E_FIXTURES: fixturesFile }
  })
  exitCode = await child.exited
} finally {
  await target.drop()
}
process.exit(exitCode)
