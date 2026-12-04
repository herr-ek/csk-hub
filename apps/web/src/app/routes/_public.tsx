import { createFileRoute } from "@tanstack/react-router"
import { PublicLayout } from "@/app/AppLayouts"

/** Sign-in, recovery and information pages, open to everyone. */
export const Route = createFileRoute("/_public")({ component: PublicLayout })
