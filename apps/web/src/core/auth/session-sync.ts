import { useRouter } from "@tanstack/react-router"
import { useCallback } from "react"

/**
 * After signing in or out: reloads the session in this tab, tells the other open tabs to reload
 * theirs, drops the previous identity's reads, then replaces the current page with `href`. `href`
 * may carry a query, such as a sign-in's `returnTo`.
 */
export function useSessionChanged() {
  const router = useRouter()
  return useCallback(
    async (href: string) => {
      await router.options.context.sessionChanged()
      await router.navigate({ href, replace: true })
    },
    [router]
  )
}

/** After a 401 or an account-status event: reloads the session and re-checks the current page's access. */
export function useReauthenticate() {
  return useRouter().options.context.reauthenticate
}
