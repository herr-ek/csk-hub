import { createFileRoute } from "@tanstack/react-router"
import { requireCapability } from "@/app/pages"

/** Events administration, for Admins who may also administer Events. */
export const Route = createFileRoute("/_app/admin/events")({
  beforeLoad: ({ context, location }) => requireCapability(context, location, "administerEvents")
})
