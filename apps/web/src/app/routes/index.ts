import type { Page } from "../pages"
import { accountPages } from "./account"
import { adminPages } from "./admin"
import { eventPages } from "./events"
import { homePages } from "./home"
import { memberPages } from "./members"
import { messagingPages } from "./messaging"
import { oauthPages } from "./oauth"
import { postPages } from "./posts"
import { publicPages } from "./public"

/**
 * Every page, by area. Add an area as `routes/<area>.tsx` exporting its `Page[]`, then list it
 * here: under `signedInPages` for the app shell, or `publicPages` for the sign-in layout.
 */
export const signedInPages: Page[] = [
  ...homePages,
  ...accountPages,
  ...memberPages,
  ...messagingPages,
  ...postPages,
  ...eventPages,
  ...adminPages,
  ...oauthPages
]

export { publicPages }
