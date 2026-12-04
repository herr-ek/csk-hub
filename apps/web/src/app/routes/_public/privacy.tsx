import { createFileRoute } from "@tanstack/react-router"
import { PrivacyPage } from "@/app/screens/PublicScreens"
import { pageTitle } from "@/core/navigation/page-title"

export const Route = createFileRoute("/_public/privacy")({
  head: ({ match }) => pageTitle(match, match.context.t("Public.info.privacyTitle")),
  component: PrivacyPage
})
