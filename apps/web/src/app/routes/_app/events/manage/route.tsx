import { createFileRoute } from "@tanstack/react-router"

/** Managing Events: the ones the caller organises, new Events and the rehearsal schedule. */
export const Route = createFileRoute("/_app/events/manage")({
  staticData: { crumb: "eventsManage" }
})
