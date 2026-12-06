import { isLocale } from "@csk-hub/shared/core/i18n/locales"
import { parseSafeInternalPath } from "@csk-hub/shared/core/navigation/navigation-utils"
import { ROUTES } from "@csk-hub/shared/core/navigation/site"
import { hasAdminRole } from "@csk-hub/shared/shared/roles"
import { type LinkOptions, redirect } from "@tanstack/react-router"

/** A page's absolute path in the route tree, so a link or redirect to a page that does not exist fails typecheck. */
export type AppPath = Exclude<NonNullable<LinkOptions["to"]>, "." | "..">

/** Where a signed-in User lands when nothing asked for another page. */
export function landingPath(role: string | null | undefined): AppPath {
  return hasAdminRole(role) ? ROUTES.admin : ROUTES.home
}

export function getPostLoginPath(role: string | null | undefined, returnTo?: string) {
  return parseSafeInternalPath(returnTo) ?? landingPath(role)
}

/** Sends a signed-out caller to sign-in, which brings them back to `returnTo` when it is a safe internal path. */
export function loginRedirect(returnTo: string) {
  return redirect({ to: ROUTES.login, search: { returnTo: parseSafeInternalPath(returnTo) } })
}

export function twoFactorPath(methods: string[], returnTo?: string) {
  const params = new URLSearchParams({ methods: methods.join(",") })
  const safePath = parseSafeInternalPath(returnTo)
  if (safePath) params.set("returnTo", safePath)
  return `${ROUTES.twoFactor}?${params.toString()}`
}

export function isActiveRoute(pathname: string, href: string) {
  const [, first, ...rest] = pathname.split("/")
  const path = isLocale(first) ? `/${rest.join("/")}` : pathname
  if (href === ROUTES.home) return path === ROUTES.home
  return path === href || path.startsWith(`${href}/`)
}
