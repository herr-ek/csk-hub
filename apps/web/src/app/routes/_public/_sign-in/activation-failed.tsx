import { createFileRoute } from "@tanstack/react-router"
import { ActivationFailedPage } from "@/app/screens/PublicScreens"
import { pageTitle } from "@/core/navigation/page-title"

export const Route = createFileRoute("/_public/_sign-in/activation-failed")({
  head: ({ match }) => pageTitle(match, match.context.t("Public.activationFailed.pageTitle")),
  component: ActivationFailedPage
})
