import { createRoute } from "@tanstack/react-router"
import type { publicLayout } from "../AppLayouts"
import { withLazyScreen } from "./lazy-screen"

const screens = () => import("../screens/PublicScreens")

/** Sign-in, recovery and information pages, in the public layout. */
export function publicRoutes(parent: typeof publicLayout) {
  return [
    withLazyScreen(createRoute({ getParentRoute: () => parent, path: "/login" }), () =>
      screens().then((m) => ({ component: m.LoginPage }))
    ),
    withLazyScreen(createRoute({ getParentRoute: () => parent, path: "/two-factor" }), () =>
      screens().then((m) => ({ component: m.TwoFactorPage }))
    ),
    // Signed in by the invitation's magic link; the route access rules send anyone else to sign-in.
    withLazyScreen(createRoute({ getParentRoute: () => parent, path: "/activate" }), () =>
      screens().then((m) => ({ component: m.ActivatePage }))
    ),
    withLazyScreen(createRoute({ getParentRoute: () => parent, path: "/activation-failed" }), () =>
      screens().then((m) => ({ component: m.ActivationFailedPage }))
    ),
    withLazyScreen(createRoute({ getParentRoute: () => parent, path: "/forgot-password" }), () =>
      screens().then((m) => ({ component: m.ForgotPasswordPage }))
    ),
    withLazyScreen(createRoute({ getParentRoute: () => parent, path: "/reset-password" }), () =>
      screens().then((m) => ({ component: m.ResetPasswordPage }))
    ),
    withLazyScreen(createRoute({ getParentRoute: () => parent, path: "/privacy" }), () =>
      screens().then((m) => ({ component: m.PrivacyPage }))
    ),
    withLazyScreen(createRoute({ getParentRoute: () => parent, path: "/support" }), () =>
      screens().then((m) => ({ component: m.SupportPage }))
    )
  ] as const
}
