import { isLocale, type Locale } from "@csk-hub/shared/core/i18n/locales"

export const localeCookie = {
  name: "LOCALE",
  path: "/",
  maxAge: 60 * 60 * 24 * 365,
  sameSite: "lax"
} as const

type LocaleCookieStore = {
  set: (cookie: typeof localeCookie & { value: Locale }) => unknown
}

export function writeLocaleCookie(store: LocaleCookieStore, locale: Locale) {
  store.set({ ...localeCookie, value: locale })
}

/** A cookie is a per-browser choice, so it takes precedence over a member's saved default. */
export function getLocaleCookieValue(value: string | null | undefined): Locale | undefined {
  return isLocale(value) ? value : undefined
}

/** This browser's own locale choice, if it has made one. */
export function readBrowserLocaleCookie(): Locale | undefined {
  return getLocaleCookieValue(readBrowserCookie(localeCookie.name)) ?? migrateNextLocaleCookie()
}

// Remove this fallback once the old cookies have expired: a year after the rename (`maxAge`).
const nextLocaleCookieName = "NEXT_LOCALE"

/** Moves a choice saved under next-intl's cookie name to `LOCALE`. */
function migrateNextLocaleCookie(): Locale | undefined {
  const locale = getLocaleCookieValue(readBrowserCookie(nextLocaleCookieName))
  if (!locale) return undefined
  writeBrowserLocaleCookie(locale)
  document.cookie = `${nextLocaleCookieName}=; path=/; max-age=0`
  return locale
}

function readBrowserCookie(name: string) {
  return document.cookie
    .split("; ")
    .find((cookie) => cookie.startsWith(`${name}=`))
    ?.slice(name.length + 1)
}

export function writeBrowserLocaleCookie(locale: Locale) {
  document.cookie = `${localeCookie.name}=${locale}; path=${localeCookie.path}; max-age=${localeCookie.maxAge}; samesite=${localeCookie.sameSite}`
}
