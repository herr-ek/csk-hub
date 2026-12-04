import { useQuery } from "@tanstack/react-query"
import { useEffect } from "react"
import { capabilitiesQuery } from "@/core/api-client/capabilities"
import { useLocaleControl } from "@/core/i18n/I18nProvider"

/** Starts a browser without a locale choice in the member's saved locale, once it is known. */
export function SavedLocale() {
  const saved = useQuery(capabilitiesQuery).data?.locale
  const { adoptSavedLocale } = useLocaleControl()
  useEffect(() => {
    if (saved !== undefined) void adoptSavedLocale(saved)
  }, [saved, adoptSavedLocale])
  return null
}
