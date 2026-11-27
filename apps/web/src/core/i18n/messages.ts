import type { Locale } from "@csk-hub/shared/core/i18n/locales"
import de from "@messages/de.json"
import en from "@messages/en.json"
import sv from "@messages/sv.json"

/** The catalogue shape; English is canonical. */
export type Messages = typeof en

/**
 * Every catalogue at once, for tests. The app loads only the active locale's catalogue
 * (`loadMessages` in `client.tsx`), so this module must stay out of the browser bundle.
 */
export function getMessages(locale: Locale): Messages {
  return { en, sv, de }[locale]
}
