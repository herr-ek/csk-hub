import { useSuspenseQuery } from "@tanstack/react-query"
import { useLocation } from "@tanstack/react-router"
import { useTranslations } from "@/core/i18n/translations"
import { OAuthConsentForm } from "./OAuthConsentForm"
import { consentRequestQuery } from "./queries"

/** The consent page: the provider redirects here with the signed authorization request as the query string. */
export function OAuthConsentPage() {
  return <OAuthConsent query={useLocation({ select: (location) => location.searchStr.replace(/^\?/, "") })} />
}

/** Asks the signed-in User whether a Hub OIDC client may sign them in. */
export function OAuthConsent({ query }: { query: string }) {
  const t = useTranslations("OidcClients")
  const { data: request } = useSuspenseQuery(consentRequestQuery(query))

  return (
    <main className="mx-auto flex w-full max-w-lg flex-col gap-4 px-4 py-8">
      {request ? (
        <>
          <h1 className="text-2xl font-semibold">{t("consentTitle", { name: request.clientName })}</h1>
          <p className="break-all">{request.redirectHost}</p>
          <p>{t("consentDescription")}</p>
          <p>{request.scopes.join(" ")}</p>
          <OAuthConsentForm />
        </>
      ) : (
        <p role="alert">{t("error")}</p>
      )}
    </main>
  )
}
