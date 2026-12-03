import type { SignedInRoute } from "../AppLayouts"
import { accountRoutes } from "./account"
import { adminRoutes } from "./admin"
import { eventRoutes } from "./events"
import { homeRoutes } from "./home"
import { memberRoutes } from "./members"
import { messagingRoutes } from "./messaging"
import { oauthRoutes } from "./oauth"
import { postRoutes } from "./posts"

export function signedInRoutes(parent: SignedInRoute) {
  return [
    ...homeRoutes(parent),
    ...accountRoutes(parent),
    ...memberRoutes(parent),
    ...messagingRoutes(parent),
    ...eventRoutes(parent),
    ...adminRoutes(parent),
    ...oauthRoutes(parent),
    ...postRoutes(parent)
  ] as const
}

export { publicRoutes } from "./public"
