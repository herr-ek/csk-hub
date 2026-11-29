import { expect } from "bun:test"
import { eq } from "drizzle-orm"
import { createApi } from "@/api/app"
import { createAuth } from "@/core/auth"
import { user } from "@/core/db/schema/auth"
import { type ApiDependencies, createApiDependencies } from "@/core/http"
import { createClient } from "../../web/src/core/api-client/generated/client"
import type { TestDatabase } from "./database"

export const testOrigin = "http://localhost:3101"
const password = "api-test-password"
const secret = "api-disposable-test-secret-0123456789"

export type TestMember = { id: string; email: string; name: string }

/**
 * The real API over a disposable database, signed in through Better Auth like a browser. Requests
 * carry the Hub `Origin`, as the web app and native clients do.
 */
export function createApiHarness(
  database: TestDatabase,
  {
    origin = testOrigin,
    override = (dependencies) => dependencies
  }: {
    origin?: string
    /** Replaces dependencies, to fail an outside service or to act in the middle of a request. */
    override?: (dependencies: ApiDependencies) => ApiDependencies
  } = {}
) {
  const twoFactorCodes: string[] = []
  const auth = createAuth({
    database: database.db,
    baseURL: origin,
    production: false,
    allowLocalCallbacks: true,
    secret,
    // Better Auth otherwise skips origin checks under NODE_ENV=test.
    advanced: { disableOriginCheck: false },
    sendTwoFactorOtp: async ({ otp }) => {
      twoFactorCodes.push(otp)
    }
  })
  /** How many times routes scheduled post-commit delivery. */
  const delivery = { scheduled: 0 }
  const api = createApi(
    override(
      createApiDependencies({
        auth,
        database: database.db,
        secret,
        scheduleDelivery: () => {
          delivery.scheduled++
        }
      })
    )
  )

  async function createMember({ role = "user", name = "Singer" }: { role?: "user" | "admin"; name?: string } = {}) {
    const email = `${crypto.randomUUID()}@example.test`
    const created = await auth.api.createUser({ body: { email, password, name, role } })
    return { id: created.user.id, email, name } satisfies TestMember
  }

  function request(
    path: string,
    init: { method?: string; cookie?: string; body?: unknown; origin?: string | null; headers?: HeadersInit } = {}
  ) {
    const headers = new Headers(init.headers)
    if (init.origin !== null) headers.set("origin", init.origin ?? origin)
    if (init.cookie) headers.set("cookie", init.cookie)
    if (init.body !== undefined && !headers.has("content-type")) headers.set("content-type", "application/json")
    const body = init.body === undefined || init.body instanceof URLSearchParams ? init.body : JSON.stringify(init.body)
    return api.request(`${origin}${path}`, {
      method: init.method ?? (init.body === undefined ? "GET" : "POST"),
      headers,
      body
    })
  }

  async function signIn(member: TestMember) {
    const response = await request("/api/auth/sign-in/email", { body: { email: member.email, password } })
    expect(response.status).toBe(200)
    return { response, cookie: cookieHeader(response) }
  }

  async function signedIn(options?: Parameters<typeof createMember>[0]) {
    const member = await createMember(options)
    const { cookie } = await signIn(member)
    return { member, cookie }
  }

  /** The generated TypeScript client, sending the session cookie as a server-side caller would. */
  function client(cookie?: string) {
    return createClient({
      baseUrl: origin,
      headers: { origin, ...(cookie ? { cookie } : {}) },
      fetch: Object.assign(async (input: RequestInfo | URL, init?: RequestInit) => api.request(input, init), {
        preconnect: fetch.preconnect
      })
    })
  }

  /** Changes a User's authority behind the API's back, as another Admin's command would. */
  async function setAccount(userId: string, values: { role?: "user" | "admin"; banned?: boolean }) {
    await database.db.update(user).set(values).where(eq(user.id, userId))
  }

  return {
    api,
    auth,
    db: database.db,
    delivery,
    twoFactorCodes,
    createMember,
    request,
    signIn,
    signedIn,
    client,
    setAccount
  }
}

/** The `cookie` request header a browser would send back after this response. */
export function cookieHeader(response: Response) {
  return response.headers
    .getSetCookie()
    .map((value) => value.split(";")[0])
    .join("; ")
}

/** The names of the cookies this response tells the browser to delete, sorted. */
export function clearedCookies(response: Response) {
  return response.headers
    .getSetCookie()
    .filter((value) => /;\s*Max-Age=0(;|$)/i.test(value))
    .map((value) => value.split("=")[0])
    .sort()
}

/** Better Auth's cookies for a session, under the secure-context prefix used over HTTPS. */
export function sessionCookieNames(prefix: "" | "__Secure-" = "") {
  return ["session_data", "session_token", "dont_remember"].map((name) => `${prefix}better-auth.${name}`).sort()
}

export type ApiHarness = ReturnType<typeof createApiHarness>
