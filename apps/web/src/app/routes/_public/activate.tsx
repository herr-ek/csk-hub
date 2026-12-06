import { createFileRoute, redirect } from "@tanstack/react-router"
import { ActivatePage } from "@/app/screens/PublicScreens"
import { loginPath } from "@/core/navigation/navigation-utils"

/** Signed in by the invitation's magic link; anyone else goes to sign-in. */
export const Route = createFileRoute("/_public/activate")({
  beforeLoad: ({ context, location }) => {
    if (!context.session) throw redirect({ href: loginPath(location.href) })
  },
  component: ActivatePage
})
