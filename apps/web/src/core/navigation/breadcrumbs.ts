import type { AnyRouteMatch, LinkOptions } from "@tanstack/react-router"
import type { Messages } from "@/core/i18n/messages"

/** A breadcrumb label, translated as `Navigation.routes.<label>`. */
export type CrumbLabel = keyof Messages["Navigation"]["routes"]

export type Crumb = { label: CrumbLabel; to: NonNullable<LinkOptions["to"]> }

declare module "@tanstack/react-router" {
  interface StaticDataRouteOption {
    /** The route's own breadcrumb, which the pages below it show as a link. */
    crumb?: CrumbLabel
    /**
     * The crumbs above this route, for a page whose breadcrumb does not follow its address. A loader
     * can return `crumbParents` instead, when the page's data decides them.
     */
    crumbParents?: readonly Crumb[]
  }
}

type CrumbMatch = Pick<AnyRouteMatch, "pathname" | "staticData" | "loaderData">

function loadedParents(loaderData: unknown): readonly Crumb[] | undefined {
  return loaderData && typeof loaderData === "object" && "crumbParents" in loaderData
    ? (loaderData.crumbParents as readonly Crumb[])
    : undefined
}

/**
 * The breadcrumb trail of the matched routes, from the top section down: each route with a `crumb`,
 * linking to its own path. A route's `crumbParents` replace the crumbs above it.
 */
export function breadcrumbTrail(matches: readonly CrumbMatch[]): Crumb[] {
  let trail: Crumb[] = []
  for (const { pathname, staticData, loaderData } of matches) {
    const parents = loadedParents(loaderData) ?? staticData.crumbParents
    if (parents) trail = [...parents]
    // A matched path is a route path with its parameters filled in.
    if (staticData.crumb) trail.push({ label: staticData.crumb, to: pathname.replace(/\/$/, "") as Crumb["to"] })
  }
  return trail
}
