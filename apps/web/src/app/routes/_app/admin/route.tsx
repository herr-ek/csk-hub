import { hasAdminRole } from "@csk-hub/shared/shared/roles"
import { createFileRoute } from "@tanstack/react-router"
import { forbidden, MissingOrForbidden } from "@/app/ErrorScreens"

/**
 * The Admin overview and its management pages. A non-Admin sees "No access" inside the shell,
 * before any page loads; the API refuses them again. The session's role only shapes navigation.
 */
export const Route = createFileRoute("/_app/admin")({
  staticData: { crumb: "admin" },
  beforeLoad: ({ context }) => {
    if (!hasAdminRole(context.session.user.role)) throw forbidden()
  },
  notFoundComponent: MissingOrForbidden
})
