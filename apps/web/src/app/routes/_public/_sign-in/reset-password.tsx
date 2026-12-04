import { createFileRoute } from "@tanstack/react-router"
import { z } from "zod"
import { ResetPasswordPage } from "@/app/screens/PublicScreens"
import { pageTitle } from "@/core/navigation/page-title"
import { firstSearchParam } from "@/core/navigation/search"

/** Better Auth's reset link: its `token`, or an `error` for an invalid one. */
export const Route = createFileRoute("/_public/_sign-in/reset-password")({
  validateSearch: z.object({
    token: firstSearchParam(z.string()),
    email: firstSearchParam(z.string()),
    error: firstSearchParam(z.string())
  }),
  head: ({ match }) => pageTitle(match, match.context.t("Public.passwordReset.resetPageTitle")),
  component: ResetPasswordPage
})
