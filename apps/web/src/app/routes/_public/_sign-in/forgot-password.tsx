import { createFileRoute } from "@tanstack/react-router"
import { ForgotPasswordPage } from "@/app/screens/PublicScreens"

export const Route = createFileRoute("/_public/_sign-in/forgot-password")({ component: ForgotPasswordPage })
