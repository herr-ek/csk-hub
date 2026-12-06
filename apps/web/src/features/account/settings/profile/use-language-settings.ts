import { useSaveLocalePreference } from "@/core/i18n/locale-preference"
import { useTranslations } from "@/core/i18n/translations"

/** Saves the member's locale preference before the locale switcher applies it. */
export function useLanguageSettings() {
  const t = useTranslations("AccountSettings")
  const { persist, failed } = useSaveLocalePreference()
  return { error: failed ? t("languageUpdateFailed") : undefined, persistLocale: persist }
}
