import { createFileRoute } from "@tanstack/react-router"
import { z } from "zod"
import { LoginPage } from "@/app/screens/PublicScreens"
import { firstSearchParam } from "@/core/navigation/search"

/** A page to go back to after signing in. A signed OAuth request's parameters pass through untouched. */
export const Route = createFileRoute("/_public/_sign-in/login")({
  validateSearch: z.object({ returnTo: firstSearchParam(z.string()) }),
  component: LoginPage
})
