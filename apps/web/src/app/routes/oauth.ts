import { createRoute } from "@tanstack/react-router"
import { consentRequestQuery } from "@/features/oidc-clients/queries"
import type { SignedInRoute } from "../AppLayouts"
import { load } from "../pages"
import { withLazyScreen } from "./lazy-screen"

/** Hub OIDC sign-in for CSK-managed applications. */
export function oauthRoutes(parent: SignedInRoute) {
  return [
    withLazyScreen(
      createRoute({
        path: "/oauth/consent",
        getParentRoute: () => parent,
        loader: ({ context, location }) =>
          load(context, location, consentRequestQuery(location.searchStr.replace(/^\?/, "")))
      }),
      () => import("@/features/oidc-clients").then(({ OAuthConsentPage }) => ({ component: OAuthConsentPage }))
    )
  ] as const
}
