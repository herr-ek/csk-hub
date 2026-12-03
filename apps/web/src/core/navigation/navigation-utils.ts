import { isLocale } from "@csk-hub/shared/core/i18n/locales"
import { parseSafeInternalPath } from "@csk-hub/shared/core/navigation/navigation-utils"
import { hasAdminRole } from "@csk-hub/shared/shared/roles"
import type { LinkOptions } from "@tanstack/react-router"

/** A path in the route tree, checked by `bun typecheck`. */
export type RoutePath = NonNullable<LinkOptions["to"]>

const HOME = "/" satisfies RoutePath
const LOGIN = "/login" satisfies RoutePath
const TWO_FACTOR = "/two-factor" satisfies RoutePath
const ADMIN = "/admin" satisfies RoutePath

export function getPostLoginPath(role: string | null | undefined, returnTo?: string) {
  const safePath = parseSafeInternalPath(returnTo)
  if (safePath) return safePath
  return hasAdminRole(role) ? ADMIN : HOME
}

export function loginPath(returnTo?: string) {
  const safePath = parseSafeInternalPath(returnTo)
  return safePath ? `${LOGIN}?returnTo=${encodeURIComponent(safePath)}` : LOGIN
}

export function twoFactorPath(methods: string[], returnTo?: string) {
  const params = new URLSearchParams({ methods: methods.join(",") })
  const safePath = parseSafeInternalPath(returnTo)
  if (safePath) params.set("returnTo", safePath)
  return `${TWO_FACTOR}?${params.toString()}`
}

export function isActiveRoute(pathname: string, href: string) {
  const [, first, ...rest] = pathname.split("/")
  const path = isLocale(first) ? `/${rest.join("/")}` : pathname
  if (href === HOME) return path === HOME
  return path === href || path.startsWith(`${href}/`)
}
