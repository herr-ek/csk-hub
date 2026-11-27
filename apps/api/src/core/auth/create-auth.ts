import { drizzleAdapter } from "@better-auth/drizzle-adapter/relations-v2"
import { app } from "@csk-hub/shared/core/config/app"
import { type BetterAuthOptions, betterAuth } from "better-auth"
import { testUtils } from "better-auth/plugins"
import type { Database } from "@/core/db"
import * as schema from "@/core/db/schema/auth"
import { createAuthPlugins } from "./auth-plugins"
import { oauthDisabledPaths } from "./oauth/provider"

export type AuthSettings = {
  database: Database
  baseURL: NonNullable<BetterAuthOptions["baseURL"]>
  /** Production requires email verification and omits Better Auth's test utilities. */
  production: boolean
  /** Lets OIDC clients register plain-HTTP loopback callbacks, for local development only. */
  allowLocalCallbacks?: boolean
  /** Tests only: a fixed secret. Hosts leave it unset so Better Auth reads BETTER_AUTH_SECRET. */
  secret?: string
  /** Tests only: Better Auth skips origin checks under NODE_ENV=test unless this re-enables them. */
  advanced?: BetterAuthOptions["advanced"]
  sendTwoFactorOtp?: (data: { user: { email: string }; otp: string }) => Promise<void>
}

async function sendTwoFactorOtpEmail({ user, otp }: { user: { email: string }; otp: string }) {
  const { sendTwoFactorOtpEmail } = await import("@/core/email")
  await sendTwoFactorOtpEmail({ email: user.email, otp })
}

/**
 * The single Better Auth configuration: Invite-only sign-up, cookies, trusted origins, plugins and
 * session caching. Every host builds its instance here so identity behaviour cannot diverge.
 * Creating an instance reads no environment and opens no connection.
 */
export function createAuth({
  database,
  baseURL,
  production,
  allowLocalCallbacks = false,
  secret,
  advanced,
  sendTwoFactorOtp = sendTwoFactorOtpEmail
}: AuthSettings) {
  return betterAuth({
    appName: app.name,
    baseURL,
    ...(secret ? { secret } : {}),
    ...(advanced ? { advanced } : {}),
    disabledPaths: ["/token", ...oauthDisabledPaths],
    database: drizzleAdapter(database, {
      provider: "pg",
      schema
    }),
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
      requireEmailVerification: production,
      sendResetPassword: async ({ user, url }) => {
        const { sendResetPasswordEmail } = await import("@/core/email")
        await sendResetPasswordEmail({ user, url })
      },
      revokeSessionsOnPasswordReset: true
    },
    session: {
      cookieCache: {
        enabled: true,
        maxAge: 300
      }
    },
    plugins: [
      ...createAuthPlugins(database, allowLocalCallbacks, sendTwoFactorOtp),
      ...(production ? [] : [testUtils()])
    ]
  } satisfies BetterAuthOptions)
}

export type Auth = ReturnType<typeof createAuth>
