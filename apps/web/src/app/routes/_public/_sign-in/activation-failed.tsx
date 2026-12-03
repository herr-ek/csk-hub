import { createFileRoute } from "@tanstack/react-router"
import { ActivationFailedPage } from "@/app/screens/PublicScreens"

export const Route = createFileRoute("/_public/_sign-in/activation-failed")({ component: ActivationFailedPage })
