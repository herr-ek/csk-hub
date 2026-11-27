import { capabilitiesQuery } from "@/core/api-client/capabilities"
import { accountSessionQuery } from "@/features/account/settings/queries"
import { load, type Page } from "../pages"

export const accountPages: Page[] = [
  {
    path: "/me/settings",
    screen: () =>
      import("@/features/account/settings").then((m) => ({
        component: m.AccountSettingsScreen,
        pending: m.AccountSettingsPending
      })),
    // The capabilities read refuses a User who is no longer active, which Better Auth's session does not.
    loader: ({ context, location }) => load(context, location, capabilitiesQuery, accountSessionQuery)
  }
]
