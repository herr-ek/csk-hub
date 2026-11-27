import type { Locale } from "@csk-hub/shared/core/i18n/locales"
import { useState } from "react"
import { saveLocalePreference } from "@/core/i18n/locale-preference"
import { useTranslations } from "@/core/i18n/translations"

/** Saves the member's locale preference before the locale switcher applies it. */
export function useLanguageSettings() {
  const t = useTranslations("AccountSettings")
  const [error, setError] = useState<string>()

  async function persistLocale(locale: Locale) {
    setError(undefined)
    const saved = await saveLocalePreference(locale)
    if (!saved) setError(t("languageUpdateFailed"))
    return saved
  }

  return { error, persistLocale }
}
