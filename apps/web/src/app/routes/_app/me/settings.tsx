import { createFileRoute } from "@tanstack/react-router"
import { load } from "@/app/pages"
import { capabilitiesQuery } from "@/core/api-client/capabilities"
import { AccountSettingsPending, AccountSettingsScreen } from "@/features/account/settings"
import { accountSessionQuery } from "@/features/account/settings/queries"

export const Route = createFileRoute("/_app/me/settings")({
  // The capabilities read refuses a User who is no longer active, which Better Auth's session does not.
  loader: ({ context, location }) => load(context, location, capabilitiesQuery, accountSessionQuery),
  pendingComponent: AccountSettingsPending,
  component: AccountSettingsScreen
})
