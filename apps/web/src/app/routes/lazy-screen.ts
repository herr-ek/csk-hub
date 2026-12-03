import { type AnyRoute, LazyRoute, type LazyRouteOptions } from "@tanstack/react-router"

export function withLazyScreen<Route extends AnyRoute>(route: Route, load: () => Promise<LazyRouteOptions>): Route {
  route.lazy(async () => new LazyRoute({ id: route.id, ...(await load()) }))
  return route
}

/** The router's search parser preserves plain strings and repeated keys. */
export function routeSearch(search: Record<string, string | string[] | undefined>) {
  return search
}
