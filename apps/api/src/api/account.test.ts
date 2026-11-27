import { afterAll, describe, expect, test } from "bun:test"
import { cookieHeader, createApiHarness } from "@test/api"
import { createTestDatabase } from "@test/database"
import { sql } from "drizzle-orm"
import { pushSubscription } from "@/core/db/schema/notifications"
import {
  activateAccount,
  getCurrentCapabilities,
  removePushSubscription,
  updateLocalePreference
} from "../../../web/src/core/api-client/generated"

const database = await createTestDatabase()
afterAll(() => database?.drop())

const none = {
  admin: false,
  administerUsers: false,
  manageOrganisation: false,
  administerEvents: false,
  broadcastNotifications: false
}

describe.skipIf(!database)("Current User capabilities over HTTP", () => {
  const t = database as NonNullable<typeof database>
  const hub = createApiHarness(t)

  test("describes an ordinary member without administrative capabilities", async () => {
    const { member, cookie } = await hub.signedIn({ name: "Ordinary Olle" })

    const { data, response } = await getCurrentCapabilities({ client: hub.client(cookie) })

    expect(response?.status).toBe(200)
    expect(response?.headers.get("cache-control")).toBe("private, no-store")
    expect(data).toEqual({
      user: { id: member.id, name: "Ordinary Olle", image: null },
      locale: null,
      permissions: none
    })
  })

  test("grants an Admin every administrative capability", async () => {
    const { cookie } = await hub.signedIn({ role: "admin" })

    const { data } = await getCurrentCapabilities({ client: hub.client(cookie) })

    expect(data?.permissions).toEqual({
      admin: true,
      administerUsers: true,
      manageOrganisation: true,
      administerEvents: true,
      broadcastNotifications: true
    })
  })

  test("reflects a role change on the very next request", async () => {
    const { member, cookie } = await hub.signedIn({ role: "admin" })
    await hub.setAccount(member.id, { role: "user" })

    expect((await getCurrentCapabilities({ client: hub.client(cookie) })).data?.permissions).toEqual(none)
  })

  test("refuses a deactivated member", async () => {
    const { member, cookie } = await hub.signedIn()
    await hub.setAccount(member.id, { banned: true })

    const { response, error } = await getCurrentCapabilities({ client: hub.client(cookie) })

    expect(response?.status).toBe(401)
    expect(error).toEqual({ code: "UNAUTHENTICATED" })
  })
})

describe.skipIf(!database)("Locale preference over HTTP", () => {
  const t = database as NonNullable<typeof database>
  const hub = createApiHarness(t)

  test("saves the locale, which the capabilities then carry for the web app to start in", async () => {
    const { cookie } = await hub.signedIn()
    const client = hub.client(cookie)

    const { response } = await updateLocalePreference({ client, body: { locale: "de" } })

    expect(response?.status).toBe(204)
    expect((await getCurrentCapabilities({ client })).data?.locale).toBe("de")
  })

  test("rejects an unsupported locale and a signed-out caller", async () => {
    const { cookie } = await hub.signedIn()

    const unsupported = await hub.request("/api/v1/account/locale", {
      method: "PUT",
      cookie,
      body: { locale: "fr" }
    })
    const signedOut = await updateLocalePreference({ client: hub.client(), body: { locale: "en" } })

    expect(unsupported.status).toBe(400)
    expect(signedOut.response?.status).toBe(401)
  })
})

describe.skipIf(!database)("Removing a push binding on sign-out over HTTP", () => {
  const t = database as NonNullable<typeof database>
  const hub = createApiHarness(t)
  const endpoint = (name: string) => `https://fcm.googleapis.com/fcm/send/${name}`

  async function bind(userId: string, url: string) {
    await t.db
      .insert(pushSubscription)
      .values({ id: crypto.randomUUID(), userId, endpoint: url, p256dh: "key", auth: "auth" })
  }

  test("removes the caller's own binding, even after they became inactive", async () => {
    const { member, cookie } = await hub.signedIn()
    await bind(member.id, endpoint("own"))
    await hub.setAccount(member.id, { banned: true })

    const { data } = await removePushSubscription({ client: hub.client(cookie), body: { endpoint: endpoint("own") } })

    expect(data).toEqual({ removed: true })
  })

  test("leaves another User's binding alone", async () => {
    const other = await hub.createMember()
    await bind(other.id, endpoint("other"))
    const { cookie } = await hub.signedIn()

    const { data } = await removePushSubscription({ client: hub.client(cookie), body: { endpoint: endpoint("other") } })

    expect(data).toEqual({ removed: false })
    expect(await t.db.$count(pushSubscription, sql`${pushSubscription.endpoint} = ${endpoint("other")}`)).toBe(1)
  })

  test("rejects an endpoint that is not a push service's", async () => {
    const { cookie } = await hub.signedIn()

    const { response, error } = await removePushSubscription({
      client: hub.client(cookie),
      body: { endpoint: "http://attacker.example/push" }
    })

    expect(response?.status).toBe(400)
    expect(error).toEqual({ code: "INVALID_SUBSCRIPTION" })
  })
})

describe.skipIf(!database)("Account activation over HTTP", () => {
  const t = database as NonNullable<typeof database>
  const hub = createApiHarness(t)

  /** Invites a User without a password and opens their magic link, as the invitation email does. */
  async function openInvitation() {
    const email = `${crypto.randomUUID()}@example.test`
    await hub.auth.api.createUser({ body: { email, name: "Invited Ines", role: "user" } })
    const token = crypto.randomUUID()
    await t.db.execute(
      sql`insert into verification (id, identifier, value, expires_at)
          values (${crypto.randomUUID()}, ${`magic-link:${token}`},
                  ${JSON.stringify({ type: "magic-link", email, name: "Invited Ines" })}, now() + interval '1 hour')`
    )
    const verified = await hub.request(
      `/api/auth/magic-link/verify?token=${token}&callbackURL=/activate&errorCallbackURL=/activation-failed`
    )
    expect(new URL(verified.headers.get("location") ?? "", "http://x").pathname).toBe("/activate")
    return { email, cookie: cookieHeader(verified) }
  }

  test("sets the first password, which then signs the User in", async () => {
    const { email, cookie } = await openInvitation()

    const { response } = await activateAccount({
      client: hub.client(cookie),
      body: { password: "a-new-password", confirmPassword: "a-new-password" }
    })

    expect(response?.status).toBe(204)
    const signIn = await hub.request("/api/auth/sign-in/email", { body: { email, password: "a-new-password" } })
    expect(signIn.status).toBe(200)
  })

  test("names the password policy a rejected password breaks", async () => {
    const { cookie } = await openInvitation()
    const client = hub.client(cookie)

    const codes = await Promise.all(
      [
        { password: "", confirmPassword: "" },
        { password: "short", confirmPassword: "short" },
        { password: "a-new-password", confirmPassword: "another-password" }
      ].map(async (body) => (await activateAccount({ client, body })).error)
    )

    expect(codes).toEqual([
      { code: "PASSWORD_REQUIRED" },
      { code: "PASSWORD_TOO_SHORT" },
      { code: "PASSWORDS_MISMATCH" }
    ])
  })

  test("answers INVALID_LINK without a magic-link session", async () => {
    const { response, error } = await activateAccount({
      client: hub.client(),
      body: { password: "a-new-password", confirmPassword: "a-new-password" }
    })

    expect(response?.status).toBe(401)
    expect(error).toEqual({ code: "INVALID_LINK" })
  })
})
