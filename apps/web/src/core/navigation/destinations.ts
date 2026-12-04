import type { LinkOptions } from "@tanstack/react-router"
import {
  CalendarDays,
  CircleUser,
  House,
  LogIn,
  type LucideIcon,
  MessageCircle,
  Newspaper,
  Shield,
  Users
} from "lucide-react"

type Destination = {
  href: NonNullable<LinkOptions["to"]>
  label: "events" | "news" | "messages" | "members" | "admin" | "login" | "profile" | "routes.home"
  icon: LucideIcon
  shownTo: "user" | "admin" | "signedOut"
}

/** Everything the navigation can link to. Client Components look destinations up by id, since an icon can't be a prop. */
export const DESTINATIONS = {
  home: { href: "/", label: "routes.home", icon: House, shownTo: "user" },
  events: { href: "/events", label: "events", icon: CalendarDays, shownTo: "user" },
  news: { href: "/news", label: "news", icon: Newspaper, shownTo: "user" },
  messages: { href: "/messages", label: "messages", icon: MessageCircle, shownTo: "user" },
  members: { href: "/members", label: "members", icon: Users, shownTo: "user" },
  account: { href: "/me", label: "profile", icon: CircleUser, shownTo: "user" },
  admin: { href: "/admin", label: "admin", icon: Shield, shownTo: "admin" },
  login: { href: "/login", label: "login", icon: LogIn, shownTo: "signedOut" }
} as const satisfies Record<string, Destination>

export type DestinationId = keyof typeof DESTINATIONS

/** Use `visibleDestinations` to leave out what the viewer may not see. */
export const MENUS = {
  topBar: ["events", "news", "messages", "members", "admin", "login"],
  sheet: ["news", "events", "messages", "members", "admin"],
  quickAccess: ["events", "news", "home", "messages", "account"]
} as const satisfies Record<string, readonly DestinationId[]>

export function visibleDestinations<Id extends DestinationId>(
  menu: readonly Id[],
  viewer: { showAdmin: boolean } | null
) {
  return menu.filter((id) => {
    const { shownTo } = DESTINATIONS[id]
    if (!viewer) return shownTo === "signedOut"
    return shownTo === "user" || (shownTo === "admin" && viewer.showAdmin)
  })
}
