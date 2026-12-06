import { createFileRoute } from "@tanstack/react-router"
import { ResetPasswordPage } from "@/app/screens/PublicScreens"

export const Route = createFileRoute("/_public/_sign-in/reset-password")({ component: ResetPasswordPage })
