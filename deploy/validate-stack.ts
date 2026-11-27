/**
 * Validates a running local stack through its proxy, as a browser reaches it. Run it with
 * `deploy/local-stack.sh validate`, which supplies the stack's project and env file.
 *
 * Each check prints one line; the first failure exits non-zero. It creates one Admin per run
 * (`stack-check-…@example.test`) through the image's `admin bootstrap` command.
 */
import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"

const here = fileURLToPath(new URL(".", import.meta.url))
const envFile = process.env.STACK_ENV ?? `${here}local.env`
const project = process.env.COMPOSE_PROJECT_NAME
const stackEnv = Object.fromEntries(
  readFileSync(envFile, "utf8")
    .split("\n")
    .filter((line) => /^[A-Z_]+=/.test(line))
    .map((line) => [line.slice(0, line.indexOf("=")), line.slice(line.indexOf("=") + 1)])
)
const origin = new URL(stackEnv.BETTER_AUTH_URL ?? "https://localhost:8443").origin

class CheckFailed extends Error {}

function check(condition: unknown, message: string): asserts condition {
  if (!condition) throw new CheckFailed(message)
}

/** fetch against the proxy; Caddy's local certificate is not in the system trust store. */
function request(path: string, init: RequestInit & { cookie?: string } = {}) {
  const headers = new Headers(init.headers)
  if (init.cookie) headers.set("cookie", init.cookie)
  return fetch(`${origin}${path}`, { ...init, headers, redirect: "manual", tls: { rejectUnauthorized: false } })
}

function cookiesFrom(response: Response) {
  return response.headers
    .getSetCookie()
    .map((value) => value.split(";")[0])
    .join("; ")
}

/** Runs a command in a running service's container. */
function composeExec(args: string[]) {
  check(project, "COMPOSE_PROJECT_NAME is not set: run this through deploy/local-stack.sh validate")
  const result = Bun.spawnSync([
    "docker",
    "compose",
    "--project-name",
    project,
    "--file",
    `${here}compose.yml`,
    "--file",
    `${here}compose.local.yml`,
    "--env-file",
    envFile,
    "exec",
    "-T",
    ...args
  ])
  return { code: result.exitCode, output: `${result.stdout}${result.stderr}` }
}

const checks: Array<[string, () => Promise<void>]> = [
  [
    "unknown API paths get the API's error, not the web app",
    async () => {
      for (const path of ["/api", "/api/does-not-exist", "/api/v1/does-not-exist"]) {
        const response = await request(path)
        check(response.status === 404, `${path} answered ${response.status}`)
        check((await response.json()).code === "NOT_FOUND", `${path} did not answer NOT_FOUND`)
      }
    }
  ],
  [
    "web paths, bookmarks and deep links get the SPA; missing files do not",
    async () => {
      const index = await (await request("/")).text()
      check(index.includes('<div id="root"'), "/ is not the SPA's index.html")
      for (const path of ["/login", "/events", `/events/${crypto.randomUUID()}`, "/admin/users?x=1", "/api-guide"]) {
        const response = await request(path)
        check(response.status === 200, `${path} answered ${response.status}`)
        check(response.headers.get("content-type")?.includes("text/html"), `${path} is not HTML`)
        check((await response.text()) === index, `${path} is not the SPA's index.html`)
      }
      const script = index.match(/src="(\/assets\/[^"]+\.js)"/)?.[1]
      check(script, "index.html names no script")
      const asset = await request(script)
      check(asset.status === 200, `${script} answered ${asset.status}`)
      check(asset.headers.get("cache-control")?.includes("immutable"), `${script} is not cached as immutable`)
      for (const path of ["/assets/missing.js", "/missing.png"]) {
        const response = await request(path)
        check(response.status === 404, `${path} answered ${response.status}, not 404`)
      }
    }
  ],
  [
    "pages, API responses and the service worker carry their security headers",
    async () => {
      for (const path of ["/", "/api/auth/ok", "/service-worker.js"]) {
        const { headers } = await request(path)
        for (const [name, value] of [
          ["x-content-type-options", "nosniff"],
          ["x-frame-options", "DENY"],
          ["referrer-policy", "strict-origin-when-cross-origin"]
        ] as const) {
          check(headers.get(name) === value, `${path} has ${name}: ${headers.get(name)}`)
        }
      }
      const worker = await request("/service-worker.js")
      check(worker.status === 200, `/service-worker.js answered ${worker.status}`)
      for (const [name, value] of [
        ["content-type", "application/javascript; charset=utf-8"],
        ["cache-control", "no-cache, no-store, must-revalidate"],
        ["content-security-policy", "default-src 'self'; script-src 'self'"]
      ] as const) {
        check(worker.headers.get(name) === value, `/service-worker.js has ${name}: ${worker.headers.get(name)}`)
      }
    }
  ],
  [
    "OIDC discovery answers at both paths with the public origin as issuer",
    async () => {
      for (const path of [
        "/api/auth/.well-known/openid-configuration",
        "/.well-known/oauth-authorization-server/api/auth"
      ]) {
        const response = await request(path)
        check(response.status === 200, `${path} answered ${response.status}`)
        const metadata = await response.json()
        check(metadata.issuer === `${origin}/api/auth`, `${path} names the issuer ${metadata.issuer}`)
        check(metadata.token_endpoint?.startsWith(origin), `${path} names ${metadata.token_endpoint}`)
      }
    }
  ],
  [
    "an invited Admin signs in through Better Auth, and signing out needs Hub's Origin",
    async () => {
      const ok = await request("/api/auth/ok")
      check(ok.status === 200, `/api/auth/ok answered ${ok.status}`)
      const anonymous = await request("/api/v1/me")
      check(anonymous.status === 401, `/api/v1/me answered ${anonymous.status} without a session`)

      const email = `stack-check-${crypto.randomUUID().slice(0, 8)}@example.test`
      const invited = composeExec([
        "api",
        "bun",
        "cli.js",
        "admin",
        "bootstrap",
        "--email",
        email,
        "--name",
        "Stack Check",
        "--yes"
      ])
      check(invited.code === 0, `admin bootstrap failed:\n${invited.output}`)
      const link = invited.output.match(/https?:\/\/[^\s"'\\]+\/api\/auth\/magic-link\/verify\?[^\s"'\\]+/)?.[0]
      check(link, `no magic link in the invitation:\n${invited.output}`)
      check(new URL(link).origin === origin, `the invitation links to ${new URL(link).origin}, not ${origin}`)

      const opened = await request(new URL(link).pathname + new URL(link).search)
      check(opened.status === 302, `the magic link answered ${opened.status}`)
      const cookie = cookiesFrom(opened)
      check(cookie, "the magic link set no session cookie")
      const me = await request("/api/v1/me", { cookie })
      check(me.status === 200, `/api/v1/me answered ${me.status}`)
      check((await me.json()).isAdmin === true, "the signed-in User is not an Admin")

      const signOut = (from: string) =>
        request("/api/auth/sign-out", {
          method: "POST",
          cookie,
          headers: { "content-type": "application/json", origin: from },
          body: "{}"
        })
      const foreign = await signOut("https://attacker.invalid")
      check(foreign.status === 403, `a sign-out from another origin answered ${foreign.status}`)
      const own = await signOut(origin)
      check(own.status === 200, `sign-out answered ${own.status}: ${await own.text()}`)
      const after = await request("/api/v1/me", { cookie })
      check(after.status === 401, `/api/v1/me answered ${after.status} after signing out`)
    }
  ]
]

for (const [name, run] of checks) {
  try {
    await run()
    console.log(`✓ ${name}`)
  } catch (error) {
    console.error(`✖ ${name}\n  ${error instanceof Error ? error.message : error}`)
    process.exit(1)
  }
}
console.log(`The stack at ${origin} passed every check.`)
