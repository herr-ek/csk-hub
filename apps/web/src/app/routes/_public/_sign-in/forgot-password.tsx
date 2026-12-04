import { createFileRoute } from "@tanstack/react-router"
import { ForgotPasswordPage } from "@/app/screens/PublicScreens"
import { pageTitle } from "@/core/navigation/page-title"

export const Route = createFileRoute("/_public/_sign-in/forgot-password")({
  head: ({ match }) => pageTitle(match, match.context.t("Public.passwordReset.requestPageTitle")),
  component: ForgotPasswordPage
})
