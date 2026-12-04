import { updateLocalePreference } from "@csk-hub/api-client"
import type { Locale } from "@csk-hub/shared/core/i18n/locales"
import { mutationOptions, useMutation } from "@tanstack/react-query"
import { useCallback } from "react"
import { command } from "@/core/api-client/command"
import type { CommandError } from "@/shared/forms/command-state"

/** A valid cookie is authoritative; the saved locale only initializes browsers without one. */
export function resolveLocalePreference(
  cookieLocale: Locale | undefined,
  savedLocale: Locale | null | undefined
): Locale | undefined {
  return cookieLocale ?? savedLocale ?? undefined
}

/** Saves a signed-in member's locale, so browsers without a choice of their own start in it. */
export const saveLocalePreferenceMutation = mutationOptions<unknown, CommandError<never>, Locale>({
  mutationFn: (locale) => command(updateLocalePreference({ body: { locale } }))
})

/**
 * The member's locale preference, saved before the locale switcher applies a choice: pass
 * `persist` to `LocaleSwitcher` as `persistLocale`. A failed save keeps the current locale and
 * leaves `failed` set until the next attempt.
 */
export function useSaveLocalePreference() {
  const save = useMutation(saveLocalePreferenceMutation)
  const { mutateAsync } = save
  const persist = useCallback(
    (locale: Locale) =>
      mutateAsync(locale).then(
        () => true,
        () => false
      ),
    [mutateAsync]
  )
  return { persist, failed: save.isError }
}
