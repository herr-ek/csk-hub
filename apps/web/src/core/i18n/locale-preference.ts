import type { Locale } from "@csk-hub/shared/core/i18n/locales"
import { browserApiClient } from "@/core/api-client/browser"
import { updateLocalePreference } from "@/core/api-client/generated"

/** A valid cookie is authoritative; the saved locale only initializes browsers without one. */
export function resolveLocalePreference(
  cookieLocale: Locale | undefined,
  savedLocale: Locale | null | undefined
): Locale | undefined {
  return cookieLocale ?? savedLocale ?? undefined
}

/**
 * Saves a signed-in member's locale, so browsers without a choice of their own start in it.
 * Pass it to `LocaleSwitcher` as `persistLocale`; false keeps the current locale.
 */
export async function saveLocalePreference(locale: Locale): Promise<boolean> {
  try {
    const { response } = await updateLocalePreference({ client: browserApiClient, body: { locale } })
    return response?.ok ?? false
  } catch {
    return false
  }
}
