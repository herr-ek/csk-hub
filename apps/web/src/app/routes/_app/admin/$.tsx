import { createFileRoute } from "@tanstack/react-router"
import { NotFoundScreen } from "@/app/ErrorScreens"

/** An administration path no page claims: "No access" for a non-Admin, else "Page not found". */
export const Route = createFileRoute("/_app/admin/$")({ component: NotFoundScreen })
