import "server-only"
import type { Locale } from "@csk-hub/shared/core/i18n/locales"
import de from "@messages/de.json"
import en from "@messages/en.json"
import sv from "@messages/sv.json"

const messages = { en, sv, de }

export function getMessages(locale: Locale) {
  return messages[locale]
}
