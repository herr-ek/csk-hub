import { createFileRoute } from "@tanstack/react-router"
import { NotFoundScreen } from "@/app/AppLayouts"

/** A path no page claims: "Page not found", inside the shell. */
export const Route = createFileRoute("/_app/$")({ component: NotFoundScreen })
