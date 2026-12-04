import { Link } from "@tanstack/react-router"
import { useTranslations } from "@/core/i18n/translations"

export function ActivationFailed() {
  const t = useTranslations("Public.activationFailed")

  return (
    <>
      <header className="flex flex-col gap-1">
        <h1 className="font-semibold text-2xl tracking-normal">{t("title")}</h1>
        <p className="text-muted-foreground text-sm">{t("description")}</p>
      </header>
      <Link to="/forgot-password" className="text-sm underline underline-offset-4">
        {t("requestFreshLink")}
      </Link>
    </>
  )
}
