import { createFileRoute, redirect } from "@tanstack/react-router"
import { getPostLoginPath } from "@/core/navigation/navigation-utils"

/**
 * The pages for signing in. A signed-in caller goes to their landing page instead, unless a signed
 * OAuth request (`sig`) asks them to sign in again or a password-reset `token` authorises the
 * reset itself.
 */
export const Route = createFileRoute("/_public/_sign-in")({
  beforeLoad: ({ context: { session }, search }) => {
    const { sig, token } = search as { sig?: unknown; token?: unknown }
    if (session && sig === undefined && !token) throw redirect({ href: getPostLoginPath(session.user.role) })
  }
})
