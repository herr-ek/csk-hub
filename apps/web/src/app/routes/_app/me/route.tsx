import { createFileRoute } from "@tanstack/react-router"

/** The caller's own account: their profile and settings. */
export const Route = createFileRoute("/_app/me")({
  staticData: { crumb: "account" }
})
