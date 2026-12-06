import { app } from "@csk-hub/shared/core/config/app"
import type { AnyRouteMatch } from "@tanstack/react-router"

/** The tab title of a page without one of its own, set by the root route. */
export const appTitle = { meta: [{ title: app.name }] }

/**
 * A page's `head`: titles the tab "Page · CSK Hub". A page that failed to load keeps the app's own
 * title, as its error or "Page not found" screen names no page.
 */
export function pageTitle(match: Pick<AnyRouteMatch, "status">, title: string | undefined) {
  return match.status === "success" && title ? { meta: [{ title: `${title} · ${app.name}` }] } : {}
}
