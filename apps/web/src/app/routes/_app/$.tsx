import { createFileRoute } from "@tanstack/react-router"
import { NotFoundScreen } from "@/app/ErrorScreens"

/** A path no page claims: "Page not found", inside the shell. */
export const Route = createFileRoute("/_app/$")({ component: NotFoundScreen })
