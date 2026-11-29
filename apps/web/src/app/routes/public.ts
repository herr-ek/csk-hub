import type { Page } from "../pages"

const screens = () => import("../screens/PublicScreens")

/** Sign-in, recovery and information pages, in the public layout. */
export const publicPages: Page[] = [
  { path: "/login", screen: () => screens().then((m) => ({ component: m.LoginPage })) },
  { path: "/two-factor", screen: () => screens().then((m) => ({ component: m.TwoFactorPage })) },
  // Signed in by the invitation's magic link; the route access rules send anyone else to sign-in.
  { path: "/activate", screen: () => screens().then((m) => ({ component: m.ActivatePage })) },
  { path: "/activation-failed", screen: () => screens().then((m) => ({ component: m.ActivationFailedPage })) },
  { path: "/forgot-password", screen: () => screens().then((m) => ({ component: m.ForgotPasswordPage })) },
  { path: "/reset-password", screen: () => screens().then((m) => ({ component: m.ResetPasswordPage })) },
  { path: "/privacy", screen: () => screens().then((m) => ({ component: m.PrivacyPage })) },
  { path: "/support", screen: () => screens().then((m) => ({ component: m.SupportPage })) }
]
