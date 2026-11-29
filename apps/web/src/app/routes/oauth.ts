import { consentRequestQuery } from "@/features/oidc-clients/queries"
import { load, type Page } from "../pages"

/** Hub OIDC sign-in for CSK-managed applications. */
export const oauthPages: Page[] = [
  {
    path: "/oauth/consent",
    screen: () => import("@/features/oidc-clients").then(({ OAuthConsentPage }) => ({ component: OAuthConsentPage })),
    loader: ({ context, location }) =>
      load(context, location, consentRequestQuery(location.searchStr.replace(/^\?/, "")))
  }
]
