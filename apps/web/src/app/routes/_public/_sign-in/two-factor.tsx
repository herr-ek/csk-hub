import { createFileRoute } from "@tanstack/react-router"
import { z } from "zod"
import { TwoFactorPage } from "@/app/screens/PublicScreens"
import { firstSearchParam } from "@/core/navigation/search"

/** `methods` lists the second factors on offer, comma-separated. A signed OAuth request's parameters pass through untouched. */
export const Route = createFileRoute("/_public/_sign-in/two-factor")({
  validateSearch: z.object({
    methods: firstSearchParam(z.string()),
    returnTo: firstSearchParam(z.string())
  }),
  component: TwoFactorPage
})
