import { createFileRoute } from "@tanstack/react-router"
import { LoginPage } from "@/app/screens/PublicScreens"

export const Route = createFileRoute("/_public/_sign-in/login")({ component: LoginPage })
