import { i18n, locales } from "@better-auth/i18n"
import { passkey } from "@better-auth/passkey"
import { adminPluginOptions } from "@csk-hub/shared/core/auth/permissions"
import { app } from "@csk-hub/shared/core/config/app"
import { admin, emailOTP, jwt, magicLink, openAPI, twoFactor, username } from "better-auth/plugins"
import type { Database } from "@/core/db"
import { createOAuthProvider } from "./oauth/provider"

/** Hook order matters; production and database-backed tests share it. */
export function createAuthPlugins(
  database: Database,
  allowLocalCallbacks: boolean,
  sendTwoFactorOtp: (data: { user: { email: string }; otp: string }) => Promise<void>
) {
  return [
    jwt({ disableSettingJwtHeader: true }),
    username(),
    admin(adminPluginOptions),
    openAPI(),
    twoFactor({
      issuer: app.name,
      otpOptions: { sendOTP: sendTwoFactorOtp }
    }),
    passkey(),
    // The provider must see the session cookie after the two-factor hook has run.
    createOAuthProvider(database, allowLocalCallbacks),
    emailOTP({
      disableSignUp: true,
      expiresIn: 60 * 5,
      async sendVerificationOTP({ email, otp, type }) {
        const { sendVerificationOtpEmail } = await import("@/core/email")
        await sendVerificationOtpEmail({ email, otp, type })
      }
    }),
    magicLink({
      disableSignUp: true,
      expiresIn: 60 * 60 * 24 * 7,
      async sendMagicLink({ email, url }) {
        const { sendMagicLinkEmail } = await import("@/core/email")
        await sendMagicLinkEmail({ email, url })
      }
    }),
    i18n({
      translations: {
        en: locales.en,
        sv: locales.sv,
        de: locales.de
      }
    })
  ] as const
}
