import type { Page } from "../pages"
import { accountPages } from "./account"
import { adminPages } from "./admin"
import { eventPages } from "./events"
import { homePages } from "./home"
import { memberPages } from "./members"
import { messagingPages } from "./messaging"
import { oauthPages } from "./oauth"
import { publicPages } from "./public"

export const signedInPages: Page[] = [
  ...homePages,
  ...accountPages,
  ...memberPages,
  ...messagingPages,
  ...eventPages,
  ...adminPages,
  ...oauthPages
]

export { publicPages }
