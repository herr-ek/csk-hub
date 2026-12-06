import { describe, expect, test } from "bun:test"
import type { Locale } from "@csk-hub/shared/core/i18n/locales"
import messages from "@messages/en.json"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { renderToStaticMarkup } from "react-dom/server"
import { I18nProvider } from "@/core/i18n/I18nProvider"
import { LanguageSettings } from "./LanguageSettings"

function markupIn(locale: string) {
  return renderToStaticMarkup(
    <QueryClientProvider client={new QueryClient()}>
      <I18nProvider initial={{ locale: locale as Locale, messages }}>
        <LanguageSettings />
      </I18nProvider>
    </QueryClientProvider>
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
