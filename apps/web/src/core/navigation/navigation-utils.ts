import { isLocale } from "@csk-hub/shared/core/i18n/locales"
import { parseSafeInternalPath } from "@csk-hub/shared/core/navigation/navigation-utils"
import { ROUTES } from "@csk-hub/shared/core/navigation/site"
import { hasAdminRole } from "@csk-hub/shared/shared/roles"

export function getPostLoginPath(role: string | null | undefined, returnTo?: string) {
  const safePath = parseSafeInternalPath(returnTo)
  if (safePath) return safePath
  return hasAdminRole(role) ? ROUTES.admin : ROUTES.home
}

export function loginPath(returnTo?: string) {
  const safePath = parseSafeInternalPath(returnTo)
  return safePath ? `${ROUTES.login}?returnTo=${encodeURIComponent(safePath)}` : ROUTES.login
}

export function twoFactorPath(methods: string[], returnTo?: string) {
  const params = new URLSearchParams({ methods: methods.join(",") })
  const safePath = parseSafeInternalPath(returnTo)
  if (safePath) params.set("returnTo", safePath)
  return `${ROUTES.twoFactor}?${params.toString()}`
}

/** Posts are reached by opaque id: Swedish titles change, permalinks must not. */
export function newsPostPath(postId: string) {
  return `${ROUTES.news}/${encodeURIComponent(postId)}`
}

/** An Event's page, which its Audience reads. Admins edit it elsewhere. */
export function eventPath(eventId: string) {
  return `${ROUTES.events}/${encodeURIComponent(eventId)}`
}

export function isActiveRoute(pathname: string, href: string) {
  const [, first, ...rest] = pathname.split("/")
  const path = isLocale(first) ? `/${rest.join("/")}` : pathname
  if (href === ROUTES.home) return path === ROUTES.home
  return path === href || path.startsWith(`${href}/`)
}

export function newsPostEditPath(postId: string) {
  return `${newsPostPath(postId)}/edit`
}

export function memberProfilePath(userId: string) {
  return `${ROUTES.members}/${encodeURIComponent(userId)}`
}
