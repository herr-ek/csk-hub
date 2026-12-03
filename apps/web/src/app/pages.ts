import type { CurrentCapabilities } from "@csk-hub/api-client"
import type { QueryClient, UseSuspenseQueryOptions } from "@tanstack/react-query"
import { notFound, type ParsedLocation, redirect } from "@tanstack/react-router"
import { z } from "zod"
import { capabilitiesQuery } from "@/core/api-client/capabilities"
import { isUnauthenticated, isUnavailable } from "@/core/api-client/result"
import { reloadSession } from "@/core/auth/session"
import { loginPath } from "@/core/navigation/navigation-utils"

/** What every route's `beforeLoad` and `loader` receive; the root route adds the session. */
export type RouterContext = {
  queryClient: QueryClient
  reauthenticate: () => Promise<void>
  sessionChanged: () => Promise<void>
}

// biome-ignore lint/suspicious/noExplicitAny: each page's query keys have their own tuple type.
type Loadable = Pick<UseSuspenseQueryOptions<unknown, Error, unknown, any>, "queryKey" | "queryFn">
// biome-ignore lint/suspicious/noExplicitAny: as above, and each paged query has its own page parameter.
type InfiniteLoadable = Parameters<QueryClient["ensureInfiniteQueryData"]>[0] & { initialPageParam: any }

/**
 * Loads a page's data into the cache, or answers from it at once when the page was visited before
 * (the screen then refreshes it in the background). A paged query (`infiniteQueryOptions`) loads
 * its first page. Signed-out callers go to sign-in; refused and missing resources render the
 * not-found screen.
 */
export async function load(
  context: RouterContext,
  location: ParsedLocation,
  ...queries: (Loadable | InfiniteLoadable)[]
) {
  try {
    await Promise.all(
      queries.map((query) =>
        "initialPageParam" in query
          ? context.queryClient.ensureInfiniteQueryData(query)
          : context.queryClient.ensureQueryData(query)
      )
    )
  } catch (error) {
    if (isUnauthenticated(error)) {
      await reloadSession(context.queryClient)
      throw redirect({ href: loginPath(location.href) })
    }
    if (isUnavailable(error)) throw notFound()
    throw error
  }
}

/** A page gate on the caller's capabilities. It only hides the page; every API operation checks again. */
export async function requireCapability(
  context: RouterContext,
  location: ParsedLocation,
  permission: keyof CurrentCapabilities["permissions"]
) {
  await load(context, location, capabilitiesQuery)
  if (!context.queryClient.getQueryData(capabilitiesQuery.queryKey)?.permissions[permission]) throw notFound()
}

const uuid = z.uuid()

/**
 * Parses a UUID path parameter, in a route's `params.parse`: a malformed ID in the address renders
 * "Page not found" without asking the API. Route guards and capability gates run first, so
 * outsiders get the same answer for any ID.
 */
export function parseUuid(value: string) {
  const result = uuid.safeParse(value)
  if (!result.success) throw notFound()
  return result.data
}

/** Keeps a page's search parameters as the router parsed them: plain strings, and lists for repeated keys. */
export function routeSearch(search: Record<string, string | string[] | undefined>) {
  return search
}
