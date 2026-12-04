import { createFileRoute } from "@tanstack/react-router"
import { load } from "@/app/pages"
import { capabilitiesQuery } from "@/core/api-client/capabilities"
import { pageTitle } from "@/core/navigation/page-title"
import { AccountSettingsPending, AccountSettingsScreen } from "@/features/account/settings"
import { accountSessionQuery } from "@/features/account/settings/queries"

export const Route = createFileRoute("/_app/me/settings")({
  staticData: { crumb: "accountSettings" },
  // The capabilities read refuses a User who is no longer active, which Better Auth's session does not.
  loader: ({ context, location }) => load(context, location, capabilitiesQuery, accountSessionQuery),
  head: ({ match }) => pageTitle(match, match.context.t("AccountSettings.pageTitle")),
  pendingComponent: AccountSettingsPending,
  component: AccountSettingsScreen
})
