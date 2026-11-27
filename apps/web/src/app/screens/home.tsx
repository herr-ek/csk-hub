import { useSuspenseQuery } from "@tanstack/react-query"
import { capabilitiesQuery, currentActorQuery } from "@/core/api-client/capabilities"
import { useTranslations } from "@/core/i18n/translations"
import { usePageTitle } from "@/core/navigation/page-title"
import { Skeleton } from "@/shared/ui/base/skeleton"

/**
 * A stand-in start page until the Home ticket (#196) ports `features/home`. It reads data of its
 * own (`currentActorQuery`), so the instant-navigation journeys have a protected page whose data
 * is cached, refreshed and preloaded like any feature page's.
 */
export function PlaceholderHome() {
  const t = useTranslations("HomePage")
  usePageTitle()
  const { data: capabilities } = useSuspenseQuery(capabilitiesQuery)
  useSuspenseQuery(currentActorQuery)
  return (
    <main className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-8 sm:px-6 lg:px-8">
      <h1 className="font-heading text-2xl font-semibold">{t("greeting", { name: capabilities.user.name })}</h1>
    </main>
  )
}

export function PlaceholderHomeSkeleton() {
  return (
    <main className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-8 sm:px-6 lg:px-8">
      <Skeleton className="h-8 w-48" />
    </main>
  )
}
