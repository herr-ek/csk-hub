/**
 * The one place a database target is chosen. Local is the default and production is a
 * deliberate opt-in (`--prod`), so forgetting a flag is safe rather than dangerous.
 *
 * Nothing outside `scripts/ops` reads POSTGRES_URL_PROD. Child processes — drizzle-kit and
 * the seed scripts — are handed the selected URL as their ordinary POSTGRES_URL.
 */

export type Target = "local" | "prod"

export type Database = {
  target: Target
  url: string
  /** Credentials removed, so safe to print. */
  host: string
}

const VARIABLE: Record<Target, string> = {
  local: "POSTGRES_URL",
  prod: "POSTGRES_URL_PROD"
}

const YELLOW = "\x1b[33m"
const BOLD = "\x1b[1m"
const RESET = "\x1b[0m"

export function variableFor(target: Target): string {
  return VARIABLE[target]
}

export function databaseFor(target: Target): Database | undefined {
  const url = process.env[VARIABLE[target]]
  if (!url) return undefined

  return { target, url, host: describeHost(url) }
}

/**
 * The database a production deployment will run against: the POSTGRES_URL Vercel injects
 * into the build, which is the app's own connection string rather than POSTGRES_URL_PROD.
 */
export function deploymentDatabase(
  environment: Record<string, string | undefined> = process.env
): Database | undefined {
  const url = environment.POSTGRES_URL
  if (!url) return undefined

  return { target: "prod", url, host: describeHost(url) }
}

export function databaseOrExit(target: Target): Database {
  const database = databaseFor(target)
  if (database) return database

  console.error(`✖ ${VARIABLE[target]} is not set.`)
  console.error(
    target === "prod"
      ? "  Set it to the direct (non-pooling) Supabase connection string — port 5432, not the\n  transaction pooler on 6543, which cannot run migrations."
      : '  Copy it from .env.example — with `docker compose up -d` the value is:\n  POSTGRES_URL="postgresql://csk_hub:csk_hub@localhost:5433/csk_hub"'
  )
  process.exit(1)
}

// The banner names the host, not just "production", so a developer recognises a machine they did not
// mean to talk to.
export function announce(database: Database): void {
  if (database.target !== "prod") return

  console.error(`${YELLOW}${BOLD}⚠  PRODUCTION DATABASE${RESET}${YELLOW} — ${database.host}${RESET}`)
}

export function childEnvironment(database: Database): NodeJS.ProcessEnv {
  return { ...process.env, POSTGRES_URL: database.url }
}

function describeHost(url: string): string {
  try {
    const parsed = new URL(url)
    return `${parsed.hostname}${parsed.port ? `:${parsed.port}` : ""}${parsed.pathname}`
  } catch {
    return "<unparseable connection string>"
  }
}
