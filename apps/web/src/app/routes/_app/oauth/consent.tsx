import { createFileRoute } from "@tanstack/react-router"
import { load } from "@/app/pages"
import { OAuthConsentPage } from "@/features/oidc-clients"
import { consentRequestQuery } from "@/features/oidc-clients/queries"

/** Hub OIDC sign-in for CSK-managed applications. */
export const Route = createFileRoute("/_app/oauth/consent")({
  loader: ({ context, location }) =>
    load(context, location, consentRequestQuery(location.searchStr.replace(/^\?/, ""))),
  component: OAuthConsentPage
})
