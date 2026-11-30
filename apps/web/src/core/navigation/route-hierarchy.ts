/** Signed-in routes that have a place in the menu hierarchy, each labelled by `Navigation.routes.<id>`. */
export type MenuRouteId =
  | "news"
  | "events"
  | "eventsManage"
  | "eventsNew"
  | "eventsRehearsals"
  | "newsCompose"
  | "messages"
  | "account"
  | "accountSettings"
  | "admin"
  | "adminOidcClients"
  | "adminUsers"
  | "adminNotifications"
  | "adminChoirs"
  | "adminBoard"
  | "adminChoirPositions"
  | "adminCommittees"
  | "adminEvents"
  | "adminEventsNew"
  | "adminEventLocations"
  | "adminAbsenceReasons"
  | "adminGigGroups"

/** Routes without an entry are top-level sections. */
export const ROUTE_PARENTS: Partial<Record<MenuRouteId, MenuRouteId>> = {
  eventsManage: "events",
  eventsNew: "eventsManage",
  eventsRehearsals: "eventsManage",
  newsCompose: "news",
  accountSettings: "account",
  adminOidcClients: "admin",
  adminUsers: "admin",
  adminNotifications: "admin",
  adminChoirs: "admin",
  adminBoard: "admin",
  adminChoirPositions: "admin",
  adminCommittees: "admin",
  adminEvents: "admin",
  adminEventsNew: "adminEvents",
  adminEventLocations: "adminEvents",
  adminAbsenceReasons: "adminEvents",
  adminGigGroups: "admin"
}

export function routeTrail(id: MenuRouteId): MenuRouteId[] {
  const trail: MenuRouteId[] = [id]
  for (let parent = ROUTE_PARENTS[id]; parent; parent = ROUTE_PARENTS[parent]) trail.unshift(parent)
  return trail
}
