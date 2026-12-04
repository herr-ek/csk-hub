import { createFileRoute } from "@tanstack/react-router"

/** Gig groups administration: the list and each Gig group. */
export const Route = createFileRoute("/_app/admin/gig-groups")({
  staticData: { crumb: "adminGigGroups" }
})
