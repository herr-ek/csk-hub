import { createFileRoute } from "@tanstack/react-router"

/** Events: the upcoming ones, each Event's page and managing them. */
export const Route = createFileRoute("/_app/events")({
  staticData: { crumb: "events" }
})
