import "server-only"

import { byPresentValue, type EventStatus, type EventType } from "@csk-hub/shared/features/events/model"
import type { VoiceFamily } from "@csk-hub/shared/features/voice/model"
import { and, asc, desc, eq, gt, inArray, lte, sql } from "drizzle-orm"
import { db } from "@/core/db"
import { event, eventTarget } from "@/core/db/schema/events"
import { listGroupNames, listLocalizedGroupLabels } from "@/features/org-structure"
import { getEventManagementScope, managedEventGroupIds } from "../../access"

export type EventListFilters = {
  /** Upcoming includes ongoing Events. */
  when: "upcoming" | "past"
  status?: EventStatus
  type?: EventType
}

export type EventListRow = Awaited<ReturnType<typeof listManagedEvents>>[number]

/** Filtered to manageable Events before loading. Upcoming soonest first, past most recent first. */
export async function listManagedEvents(filters: EventListFilters, now: Date) {
  return db.transaction(async (db) => {
    const { access, facts } = await getEventManagementScope(db)
    const manageableIds = managedEventGroupIds(access, facts)
    const scope = access.actor?.isAdmin
      ? undefined
      : manageableIds.length > 0
        ? inArray(event.organiserGroupId, manageableIds)
        : sql`false`

    const upcoming = filters.when === "upcoming"
    const rows = await db
      .select({
        id: event.id,
        title: event.title,
        type: event.type,
        status: event.status,
        startsAt: event.startsAt,
        endsAt: event.endsAt,
        allDay: event.allDay,
        organiserGroupId: event.organiserGroupId
      })
      .from(event)
      .where(
        and(
          scope,
          upcoming ? gt(event.endsAt, now) : lte(event.endsAt, now),
          filters.status ? eq(event.status, filters.status) : undefined,
          filters.type ? eq(event.type, filters.type) : undefined
        )
      )
      .orderBy(upcoming ? asc(event.startsAt) : desc(event.startsAt), asc(event.title))
      .for("share")

    const targets =
      rows.length === 0
        ? []
        : await db
            .select({
              eventId: eventTarget.eventId,
              groupId: eventTarget.groupId,
              voiceFamily: eventTarget.voiceFamily
            })
            .from(eventTarget)
            .where(
              inArray(
                eventTarget.eventId,
                rows.map(({ id }) => id)
              )
            )

    const groupIds = [...rows.map(({ organiserGroupId }) => organiserGroupId), ...targets.map(({ groupId }) => groupId)]
    const labels = await listLocalizedGroupLabels(db)
    const groupNames = new Map(
      (
        await listGroupNames(
          db,
          groupIds.filter((id): id is string => id !== null)
        )
      ).map(({ id }) => [id, labels.get(id) ?? id])
    )
    const nameOf = (groupId: string | null) => (groupId ? (groupNames.get(groupId) ?? null) : null)

    return rows.map(({ organiserGroupId, ...row }) => ({
      ...row,
      organiserGroup: nameOf(organiserGroupId),
      targets: targets
        .filter(({ eventId }) => eventId === row.id)
        .map(({ groupId, voiceFamily }) => ({ group: nameOf(groupId), voiceFamily: voiceFamily as VoiceFamily | null }))
        .sort((a, b) => byPresentValue(a.group, b.group) || byPresentValue(a.voiceFamily, b.voiceFamily))
    }))
  })
}
