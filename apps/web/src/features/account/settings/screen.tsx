import type { ReactNode } from "react"
import { useTranslations } from "@/core/i18n/translations"
import { PageBreadcrumb } from "@/core/navigation/PageBreadcrumb"
import { usePageTitle } from "@/core/navigation/page-title"
import { AccountSettings } from "./account-settings"
import { AccountSettingsSkeleton } from "./account-settings-skeleton"

function SettingsPage({ children }: { children: ReactNode }) {
  const t = useTranslations("AccountSettings")
  usePageTitle(t("pageTitle"))
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 py-8 sm:px-6">
      <PageBreadcrumb route="accountSettings" />
      <div>
        <h1 className="font-heading text-2xl font-semibold">{t("pageTitle")}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{t("pageDescription")}</p>
      </div>
      {children}
    </main>
  )
}

export function AccountSettingsScreen() {
  return (
    <SettingsPage>
      <AccountSettings />
    </SettingsPage>
  )
}

export function AccountSettingsPending() {
  return (
    <SettingsPage>
      <AccountSettingsSkeleton />
    </SettingsPage>
  )
}
