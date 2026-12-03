import { createFileRoute } from "@tanstack/react-router"
import { load } from "@/app/pages"
import { OidcClientsScreen, OidcClientsScreenSkeleton } from "@/features/oidc-clients"
import { oidcClientsQuery } from "@/features/oidc-clients/queries"

export const Route = createFileRoute("/_app/admin/oidc-clients")({
  loader: ({ context, location }) => load(context, location, oidcClientsQuery),
  pendingComponent: OidcClientsScreenSkeleton,
  component: OidcClientsScreen
})
