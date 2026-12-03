import { createFileRoute } from "@tanstack/react-router"

/** Messages: the inbox and each conversation. */
export const Route = createFileRoute("/_app/messages")({
  staticData: { crumb: "messages" }
})
