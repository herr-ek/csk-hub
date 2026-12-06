import { locales } from "@csk-hub/shared/core/i18n/locales"

/**
 * The path without a locale prefix or a trailing slash. The root route redirects a path with
 * either, such as an old `/sv/news` link, to this one.
 */
export function canonicalPathname(pathname: string) {
  const path = pathname.replace(/\/+$/, "") || "/"
  const locale = locales.find((value) => path === `/${value}` || path.startsWith(`/${value}/`))
  return locale ? `/${path.slice(locale.length + 1).replace(/^\/+/, "")}` : path
}
