import { capabilitiesQuery, currentActorQuery } from "@/core/api-client/capabilities"
import { load, type Page } from "../pages"

/** The start page. A placeholder until the Home ticket (#196) replaces its screen and queries. */
export const homePages: Page[] = [
  {
    path: "/",
    screen: () =>
      import("../screens/home").then((m) => ({ component: m.PlaceholderHome, pending: m.PlaceholderHomeSkeleton })),
    loader: ({ context, location }) => load(context, location, capabilitiesQuery, currentActorQuery)
  }
]
