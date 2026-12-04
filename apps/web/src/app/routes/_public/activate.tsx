import { createFileRoute, redirect } from "@tanstack/react-router"
import { z } from "zod"
import { ActivatePage } from "@/app/screens/PublicScreens"
import { loginPath } from "@/core/navigation/navigation-utils"
import { pageTitle } from "@/core/navigation/page-title"
import { firstSearchParam } from "@/core/navigation/search"

/** Signed in by the invitation's magic link; anyone else goes to sign-in. Better Auth adds `error` to an invalid link. */
export const Route = createFileRoute("/_public/activate")({
  validateSearch: z.object({ error: firstSearchParam(z.string()) }),
  beforeLoad: ({ context, location }) => {
    if (!context.session) throw redirect({ href: loginPath(location.href) })
  },
  head: ({ match }) => pageTitle(match, match.context.t("Public.activation.pageTitle")),
  component: ActivatePage
})
