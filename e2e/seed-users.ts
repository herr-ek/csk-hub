import { randomUUID } from "node:crypto"
import type { Auth } from "../apps/api/src/core/auth/create-auth"
import type { Db } from "../apps/api/src/core/db/client"
import { E2E_PASSWORD, type E2EUser } from "./fixtures"
import { totp } from "./totp"

export type UserOptions = { role?: "user" | "admin"; invited?: boolean }

export async function seedUser(
  database: Db,
  auth: Auth,
  name: string,
  handle: string,
  { role = "user", invited = false }: UserOptions = {}
): Promise<E2EUser> {
  const username = `${handle}_${randomUUID().slice(0, 12).replace("-", "")}`
  const email = `${username}@example.test`
  const password = invited ? undefined : E2E_PASSWORD
  const { user } = await auth.api.createUser({ body: { email, password, name, role, data: { username } } })
  if (!invited) {
    try {
      // The stack's production auth requires activated members to have verified their email.
      await database.$client.query('update "user" set email_verified = true where id = $1', [user.id])
    } catch (error) {
      await removeSeedUser(database, user.id)
      throw error
    }
  }
  return { id: user.id, email, name, username }
}

export async function removeSeedUser(database: Db, userId: string) {
  await database.$client.query('delete from "user" where id = $1', [userId])
}

export async function sessionHeaders(auth: Auth, user: E2EUser) {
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

export async function enableTotp(auth: Auth, user: E2EUser) {
  const headers = await sessionHeaders(auth, user)
  const enabled = await auth.api.enableTwoFactor({ headers, body: { password: E2E_PASSWORD, method: "totp" } })
  if (enabled.method !== "totp") throw new Error("Better Auth did not enable an authenticator app.")
  const secret = new URL(enabled.totpURI).searchParams.get("secret")
  if (!secret) throw new Error("Better Auth did not return an authenticator secret.")
  await auth.api.verifyTOTP({ headers, body: { code: totp(secret) } })
  return secret
}
