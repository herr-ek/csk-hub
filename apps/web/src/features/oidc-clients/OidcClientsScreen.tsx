import { useSuspenseQuery } from "@tanstack/react-query"
import { useTranslations } from "@/core/i18n/translations"
import { PageBreadcrumb } from "@/core/navigation/PageBreadcrumb"
import { usePageTitle } from "@/core/navigation/page-title"
import { Skeleton } from "@/shared/ui/base/skeleton"
import { OidcClients } from "./OidcClients"
import { oidcClientsQuery } from "./queries"

export function OidcClientsScreen() {
  const {
    data: { items, discoveryUrl }
  } = useSuspenseQuery(oidcClientsQuery)
  const t = useTranslations("OidcClients")
  usePageTitle(t("title"))
  return (
    <main className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-4 py-8 sm:px-6">
      <PageBreadcrumb route="adminOidcClients" />
      <h1 className="font-heading text-2xl font-semibold">{t("title")}</h1>
      <p className="text-sm text-muted-foreground">{t("description")}</p>
      <div className="min-w-0 text-sm">
        <p>{t("discoveryUrl")}</p>
        <code className="break-all">{discoveryUrl}</code>
      </div>
      <OidcClients clients={items} />
    </main>
  )
}

export function OidcClientsScreenSkeleton() {
  const t = useTranslations("OidcClients")
  return (
    <main className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-4 py-8 sm:px-6" aria-busy="true">
      <PageBreadcrumb route="adminOidcClients" />
      <h1 className="font-heading text-2xl font-semibold">{t("title")}</h1>
      <Skeleton className="h-5 w-full max-w-sm" />
      <Skeleton className="h-32 w-full" />
    </main>
  )
}
