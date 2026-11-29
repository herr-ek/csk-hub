import { locales } from "@csk-hub/shared/core/i18n/locales"
import { getPostLoginPath, loginPath } from "@csk-hub/shared/core/navigation/navigation-utils"
import { ROUTES } from "@csk-hub/shared/core/navigation/site"
import { hasAdminRole } from "@csk-hub/shared/shared/roles"

export function canonicalPathname(pathname: string) {
  const path = pathname.replace(/\/+$/, "") || "/"
  const locale = locales.find((value) => path === `/${value}` || path.startsWith(`/${value}/`))
  return locale ? `/${path.slice(locale.length + 1).replace(/^\/+/, "")}` : path
}

const PUBLIC_PATHS = new Set<string>([
  ROUTES.privacy,
  ROUTES.support,
  ROUTES.login,
  ROUTES.forgotPassword,
  ROUTES.resetPassword,
  ROUTES.activationFailed,
  ROUTES.twoFactor
])
const AUTH_ENTRY_PATHS = new Set<string>([
  ROUTES.login,
  ROUTES.forgotPassword,
  ROUTES.activationFailed,
  ROUTES.twoFactor
])

export type RouteAccessPolicy = { kind: "public" } | { kind: "authenticated" } | { kind: "admin" }
export type RouteSession = { user: { id: string; role?: string | null } }
export type AccessDecision = { kind: "allow" } | { kind: "redirect"; location: string } | { kind: "forbidden" }

function isAuthEntryRoute(pathname: string, requestedPath: string): boolean {
  if (pathname === ROUTES.resetPassword) {
    return !new URL(requestedPath, "http://csk-hub.local").searchParams.get("token")
  }

  return AUTH_ENTRY_PATHS.has(pathname)
}

export function getRouteAccessPolicy(path: string): RouteAccessPolicy {
  path = canonicalPathname(path)
  if (PUBLIC_PATHS.has(path)) return { kind: "public" }

  if (path === ROUTES.admin || path.startsWith(`${ROUTES.admin}/`)) return { kind: "admin" }

  return { kind: "authenticated" }
}

export async function getRouteAccessDecision(
  pathname: string,
  session: RouteSession | null,
  requestedPath = pathname
): Promise<AccessDecision> {
  const canonical = canonicalPathname(pathname)
  if (canonical !== pathname) requestedPath = canonical + requestedPath.slice(pathname.length)
  pathname = canonical
  const policy = getRouteAccessPolicy(pathname)

  // A reset token remains accessible because it authorizes the reset workflow itself.
  const isOAuthEntry =
    (pathname === ROUTES.login || pathname === ROUTES.twoFactor) &&
    new URL(requestedPath, "http://csk-hub.local").searchParams.has("sig")
  if (session && !isOAuthEntry && isAuthEntryRoute(pathname, requestedPath))
    return { kind: "redirect", location: getPostLoginPath(session.user.role) }

  if (policy.kind === "public") return { kind: "allow" }

  if (!session) return { kind: "redirect", location: loginPath(requestedPath) }

  // Cached session roles only shape navigation; protected pages/data/actions use fresh authz.
  if (policy.kind === "admin" && !hasAdminRole(session.user.role)) return { kind: "forbidden" }

  return { kind: "allow" }
}
