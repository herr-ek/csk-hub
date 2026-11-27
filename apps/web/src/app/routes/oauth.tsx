import { useSearchString } from "@/core/navigation/router"
import { consentRequestQuery } from "@/features/oidc-clients/queries"
import { load, type Page } from "../pages"

/** Hub OIDC sign-in for CSK-managed applications. */
export const oauthPages: Page[] = [
  {
    // The provider redirects here with the signed authorization request as the query string.
    path: "/oauth/consent",
    screen: () =>
      import("@/features/oidc-clients").then(({ OAuthConsent }) => ({
        component: () => <OAuthConsent query={useSearchString()} />
      })),
    loader: ({ context, location }) =>
      load(context, location, consentRequestQuery(location.searchStr.replace(/^\?/, "")))
  }
]
