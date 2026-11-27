import { asc, count, desc, eq } from "drizzle-orm"
import { event, location } from "@/core/db/schema/events"
import type { EventsAccess } from "../../access"

export type LocationRow = Awaited<ReturnType<typeof listLocations>>[number]

/** Active ones first. Admin-only (`event.administer`). */
export async function listLocations({ database, authorize }: EventsAccess) {
  ;(await authorize(database)).requirePermission({ action: "event.administer" })
  return database
    .select({
      id: location.id,
      name: location.name,
      address: location.address,
      mapUrl: location.mapUrl,
      active: location.active,
      eventCount: count(event.id)
    })
    .from(location)
    .leftJoin(event, eq(event.locationId, location.id))
    .groupBy(location.id)
    .orderBy(desc(location.active), asc(location.name))
}
