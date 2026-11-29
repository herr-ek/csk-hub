import { loginPath } from "@csk-hub/shared/core/navigation/navigation-utils"
import type { QueryClient, UseSuspenseQueryOptions } from "@tanstack/react-query"
import { notFound, type ParsedLocation, redirect } from "@tanstack/react-router"
import type { ReactNode } from "react"
import { z } from "zod"
import { capabilitiesQuery } from "@/core/api-client/capabilities"
import type { CurrentCapabilities } from "@/core/api-client/generated"
import { isUnauthenticated, isUnavailable } from "@/core/api-client/result"
import { reloadSession } from "@/core/auth/session"

export type RouterContext = { queryClient: QueryClient; reauthenticate: () => Promise<void> }

/** A page's screen and loading state, loaded with its area's code chunk. */
export type Screen = { component: () => ReactNode; pending?: () => ReactNode }

export type PageLoaderArgs = {
  context: RouterContext
  location: ParsedLocation
  params: Record<string, string>
  search: Record<string, string | string[] | undefined>
}

/** One page of the web app, listed by its area and mounted under the signed-in or the public layout. */
export type Page = {
  /** TanStack Router path syntax: `/members/$memberId`. */
  path: string
  /**
   * The screen, loaded lazily with `import()` so each area is a code chunk of its own that loads
   * with the page or on intent. Never import a screen module statically here.
   */
  screen: () => Promise<Screen>
  /** Loads the page's queries into the cache (`load`), so a preloaded page opens without a loading state. */
  loader?: (args: PageLoaderArgs) => Promise<unknown>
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

/** Rejects a malformed ID in the address before asking the API. */
export function requireUuid(value: string | undefined) {
  const result = uuid.safeParse(value)
  if (!result.success) throw notFound()
  return result.data
}
