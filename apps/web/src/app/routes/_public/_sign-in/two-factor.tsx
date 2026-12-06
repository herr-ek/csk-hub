import { createFileRoute } from "@tanstack/react-router"
import { TwoFactorPage } from "@/app/screens/PublicScreens"

export const Route = createFileRoute("/_public/_sign-in/two-factor")({ component: TwoFactorPage })
