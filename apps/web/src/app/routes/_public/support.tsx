import { createFileRoute } from "@tanstack/react-router"
import { SupportPage } from "@/app/screens/PublicScreens"

export const Route = createFileRoute("/_public/support")({ component: SupportPage })
