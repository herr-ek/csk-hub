import { asc, count, desc, eq } from "drizzle-orm"
import { absenceReason, eventResponse } from "@/core/db/schema/events"
import type { EventsAccess } from "../../access"

export type AbsenceReasonRow = Awaited<ReturnType<typeof listAbsenceReasons>>[number]

/** Active ones first. Admin-only (`event.administer`). */
export async function listAbsenceReasons({ database, authorize }: EventsAccess) {
  ;(await authorize(database)).requirePermission({ action: "event.administer" })
  return database
    .select({
      id: absenceReason.id,
      label: absenceReason.label,
      active: absenceReason.active,
      responseCount: count(eventResponse.id)
    })
    .from(absenceReason)
    .leftJoin(eventResponse, eq(eventResponse.absenceReasonId, absenceReason.id))
    .groupBy(absenceReason.id)
    .orderBy(desc(absenceReason.active), asc(absenceReason.label))
}
