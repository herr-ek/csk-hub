import { describe, expect, test } from "bun:test"
import type { Locale } from "@csk-hub/shared/core/i18n/locales"
import messages from "@messages/en.json"
import { renderToStaticMarkup } from "react-dom/server"
import { I18nProvider } from "@/core/i18n/client"
import { LanguageSettings } from "./language-settings"

function markupIn(locale: string) {
  return renderToStaticMarkup(
    <I18nProvider initial={{ locale: locale as Locale, messages }}>
      <LanguageSettings />
    </I18nProvider>
  )
}

describe("LanguageSettings", () => {
  test("selects the active application locale when no preference is saved", () => {
    expect(markupIn("en")).toContain('value="en"')
  })

  test("falls back to the configured default for an unsupported active locale", () => {
    expect(markupIn("fr")).toContain('value="sv"')
  })
})
