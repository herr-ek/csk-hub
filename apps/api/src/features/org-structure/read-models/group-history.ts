import { cskToday, GroupType, type IsoDate, POSITION_DEFINITIONS } from "@csk-hub/shared/core/org-structure"
import type { GroupHistory, HistoryTenure } from "@csk-hub/shared/features/org-structure/model"
import { yearPhase } from "@csk-hub/shared/features/org-structure/roster"
import { and, asc, desc, eq, inArray, isNotNull } from "drizzle-orm"
import { group, section } from "@/core/db/schema/org-structure"
import { listAppointmentsForGroup } from "../appointments"
import { listDirectMemberships } from "../direct-membership"
import type { OrgStructureDatabase } from "../operation"
import { listPeople } from "../roster-reads"
import { type GroupLabelParts, listGroupLabelParts } from "../ui/group-labels"

/** One Group's past, present and planned participation. Null when the Group does not exist. */
export async function getGroupHistory(
  db: OrgStructureDatabase,
  groupId: string,
  today: IsoDate = cskToday()
): Promise<GroupHistory | null> {
  const [row] = await db.select().from(group).where(eq(group.id, groupId))
  if (!row) return null

  const [sections, memberships, appointments, sameType, annualGroups, people] = await Promise.all([
    db
      .select({ id: group.id, active: group.active, choirId: group.choirId, voice: section.voice })
      .from(section)
      .innerJoin(group, eq(group.id, section.groupId)),
    listDirectMemberships(db, groupId),
    listAppointmentsForGroup(db, groupId),
    db
      .select({ id: group.id, active: group.active, organisationYear: group.organisationYear })
      .from(group)
      .where(eq(group.type, row.type))
      .orderBy(desc(group.organisationYear), asc(group.name)),
    // The years a Choir's annual Positions can be held in are those of the committees they grant.
    db
      .selectDistinct({ year: group.organisationYear })
      .from(group)
      .where(
        and(
          inArray(group.type, [GroupType.ConcertCommittee, GroupType.GigCommittee]),
          isNotNull(group.organisationYear)
        )
      )
      .orderBy(desc(group.organisationYear)),
    listPeople(db, today)
  ])
  const own = sections.find(({ id }) => id === groupId)
  const placementSections = own ? sections.filter(({ choirId }) => choirId === own.choirId) : []
  const contexts = sameType.filter(
    ({ active, organisationYear }) =>
      active || (organisationYear !== null && yearPhase(organisationYear, today) === "ended")
  )

  const labels = await listGroupLabelParts(db, [
    ...new Set([
      groupId,
      ...contexts.map(({ id }) => id),
      ...placementSections.map(({ id }) => id),
      ...appointments.map(({ contextGroupId }) => contextGroupId)
    ])
  ])
  // Every id above names a Group that was just read.
  const label = (id: string) => labels.get(id) as GroupLabelParts

  const tenure = (appointment: (typeof appointments)[number]): HistoryTenure => ({
    id: appointment.id,
    userId: appointment.userId,
    name: appointment.name,
    positionCode: appointment.positionCode,
    contextGroupId: appointment.contextGroupId,
    organisationYear: appointment.organisationYear,
    startDate: appointment.startDate,
    endDate: appointment.endDate
  })

  return {
    group: {
      id: row.id,
      label: label(row.id),
      type: row.type as GroupType,
      active: row.active,
      organisationYear: row.organisationYear
    },
    sectionVoice: own?.voice ?? null,
    memberships: memberships.map(({ email: _email, ...membership }) => ({
      ...membership,
      startDate: membership.startDate as IsoDate,
      endDate: membership.endDate as IsoDate | null
    })),
    appointments: appointments.filter(({ contextGroupId }) => contextGroupId === groupId).map(tenure),
    granted: appointments
      .filter(({ contextGroupId }) => contextGroupId !== groupId)
      .map((appointment) => ({ ...tenure(appointment), contextLabel: label(appointment.contextGroupId) })),
    contexts: contexts.map(({ id, organisationYear }) => ({ id, organisationYear, label: label(id) })),
    placementSections: placementSections.map(({ id, active, voice }) => ({ id, active, voice, label: label(id) })),
    years: annualGroups.flatMap(({ year }) => (year === null ? [] : [year])),
    positionCodes: Object.entries(POSITION_DEFINITIONS)
      .filter(([, { context }]) => context === row.type)
      .map(([code]) => code as HistoryTenure["positionCode"]),
    people
  }
}
