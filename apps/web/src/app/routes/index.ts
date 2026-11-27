import type { Page } from "../pages"
import { homePages } from "./home"
import { memberPages } from "./members"
import { oauthPages } from "./oauth"
import { publicPages } from "./public"

/**
 * Every page, by area. Add an area as `routes/<area>.tsx` exporting its `Page[]`, then list it
 * here: under `signedInPages` for the app shell, or `publicPages` for the sign-in layout.
 */
export const signedInPages: Page[] = [...homePages, ...memberPages, ...oauthPages]

export { publicPages }
