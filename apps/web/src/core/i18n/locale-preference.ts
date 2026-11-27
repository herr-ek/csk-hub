import type { Locale } from "@csk-hub/shared/core/i18n/locales"

/** A valid cookie is authoritative; the saved locale only initializes browsers without one. */
export function resolveLocalePreference(
  cookieLocale: Locale | undefined,
  savedLocale: Locale | null | undefined
): Locale | undefined {
  return cookieLocale ?? savedLocale ?? undefined
}
