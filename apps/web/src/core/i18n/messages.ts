import type { Locale } from "@csk-hub/shared/core/i18n/locales"
import { timeZone } from "@csk-hub/shared/core/i18n/time-zone"
import de from "@messages/de.json"
import en from "@messages/en.json"
import sv from "@messages/sv.json"
import { createTranslator } from "use-intl/core"
import type { Translator } from "./translations"

/** The catalogue shape; English is canonical. */
export type Messages = typeof en

/**
 * Every catalogue at once, for tests. The app loads only the active locale's catalogue
 * (`loadMessages`), so this module must stay out of the browser bundle.
 */
export function getMessages(locale: Locale): Messages {
  return { en, sv, de }[locale]
}

/** A locale's translator, as the router context's `t` in tests. */
export function getTranslator(locale: Locale): Translator {
  return createTranslator({ locale, messages: getMessages(locale), timeZone })
}
