import { useMutation } from "@tanstack/react-query"
import { useTranslations } from "@/core/i18n/translations"
import { Button } from "@/shared/ui/base/button"
import { oauthConsentMutation } from "./mutations"

export function OAuthConsentForm() {
  const t = useTranslations("OidcClients")
  const consent = useMutation(oauthConsentMutation)
  const pending = consent.isPending
  const respond = (accept: boolean) => consent.mutate(accept)
  const error = consent.isError
  return (
    <div className="flex flex-col gap-3">
      {error && <p role="alert">{t("error")}</p>}
      <Button disabled={pending} onClick={() => respond(true)}>
        {t("allow")}
      </Button>
      <Button variant="outline" disabled={pending} onClick={() => respond(false)}>
        {t("deny")}
      </Button>
    </div>
  )
}
