import { createFileRoute, redirect } from "@tanstack/react-router"
import { AppLayout } from "@/app/AppLayouts"
import { loginPath } from "@/core/navigation/navigation-utils"

/** The signed-in shell. A signed-out caller goes to sign-in, then back to the page. */
export const Route = createFileRoute("/_app")({
  beforeLoad: ({ context, location }) => {
    if (!context.session) throw redirect({ href: loginPath(location.href) })
    return { session: context.session }
  },
  component: AppLayout
})
