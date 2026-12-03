import { eq } from "drizzle-orm"
import type { Database, Transaction } from "@/core/db"
import { event, location } from "@/core/db/schema/events"
import { RuleViolation, runEventCommand, optionalText as text } from "./operation"
import { eventRefreshRecipients, queueEventRefresh } from "./refresh"

/** Blank is absent. */
export type LocationInput = { name: string; address?: string | null; mapUrl?: string | null }

/** Names are unique among active Locations. */
export function createLocation(database: Database, input: LocationInput) {
  return runEventCommand(database, async (tx) => {
    const [created] = await tx.insert(location).values(locationValues(input)).returning({ id: location.id })
    if (!created) throw new Error("Location creation did not return a record.")
    return created
  })
}

export function updateLocation(database: Database, { locationId, ...input }: LocationInput & { locationId: string }) {
  return runEventCommand(database, async (tx) => {
    await requireActiveLocation(tx, locationId)
    await tx.update(location).set(locationValues(input)).where(eq(location.id, locationId))
    await queueEventRefresh(tx, await eventRefreshRecipients(tx, eq(event.locationId, locationId)))
  })
}

/** Events that use an archived Location keep it. */
export function archiveLocation(database: Database, locationId: string) {
  return runEventCommand(database, async (tx) => {
    await requireActiveLocation(tx, locationId)
    await tx.update(location).set({ active: false }).where(eq(location.id, locationId))
  })
}

async function requireActiveLocation(tx: Transaction, locationId: string) {
  const [row] = await tx
    .select({ active: location.active })
    .from(location)
    .where(eq(location.id, locationId))
    .for("update")
  if (!row) throw new RuleViolation("location-not-found")
  if (!row.active) throw new RuleViolation("location-archived")
}

function locationValues(input: LocationInput) {
  const mapUrl = text(input.mapUrl)
  if (mapUrl && !isWebAddress(mapUrl)) throw new RuleViolation("invalid-map-url")
  return { name: input.name.trim(), address: text(input.address), mapUrl }
}

/** The map link is shown as a link, so only a web address will do. */
function isWebAddress(value: string) {
  try {
    const { protocol } = new URL(value)
    return protocol === "https:" || protocol === "http:"
  } catch {
    return false
  }
}
