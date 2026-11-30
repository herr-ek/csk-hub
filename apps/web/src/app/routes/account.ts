import { createRoute } from "@tanstack/react-router"
import { capabilitiesQuery } from "@/core/api-client/capabilities"
import { accountSessionQuery } from "@/features/account/settings/queries"
import type { SignedInRoute } from "../AppLayouts"
import { load } from "../pages"
import { withLazyScreen } from "./lazy-screen"

export function accountRoutes(parent: SignedInRoute) {
  return [
    withLazyScreen(
      createRoute({
        path: "/me/settings",
        getParentRoute: () => parent,
        // The capabilities read refuses a User who is no longer active, which Better Auth's session does not.
        loader: ({ context, location }) => load(context, location, capabilitiesQuery, accountSessionQuery)
      }),
      () =>
        import("@/features/account/settings").then((m) => ({
          component: m.AccountSettingsScreen,
          pendingComponent: m.AccountSettingsPending
        }))
    )
  ] as const
}
