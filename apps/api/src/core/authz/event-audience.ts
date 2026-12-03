import { timeZone } from "@csk-hub/shared/core/i18n/time-zone"
import type { GroupType } from "@csk-hub/shared/core/org-structure"
import type { voice } from "@/core/db/schema/voice"

type VoiceDivision = Exclude<(typeof voice.enumValues)[number], VoiceFamily>
type VoiceFamily = Extract<(typeof voice.enumValues)[number], "S" | "A" | "T" | "B">
type IsoDate = string
const eventDay = new Intl.DateTimeFormat("sv-SE", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" })
function eventMembershipDate(instant: Date): string {
  return eventDay.format(instant)
}

// Computed from Targets and dated Memberships as of the Event's start date, never stored. Pure so
// every Target shape can be tested without a database. Positions and permission roles play no part.

export type AudienceMembership = {
  groupId: string
  groupType: GroupType
  /** The Choir the group belongs to; null for a CSK-wide group, a Choir among them. */
  choirId: string | null
  /** Set exactly on a Section Membership. */
  voice: VoiceDivision | null
  startDate: IsoDate
  /** Exclusive end boundary; null means unbounded. */
  endDate: IsoDate | null
}

export type AudienceTarget = {
  groupId: string | null
  /** The type of `groupId`'s group, which decides the Sections a Voice family is looked for in. */
  groupType: GroupType | null
  voiceFamily: VoiceFamily | null
}

export type AudienceEvent = { startsAt: Date; targets: readonly AudienceTarget[] }

/**
 * When now is supplied, Memberships whose end has passed stop granting future Event access.
 * At or after startsAt, historical Memberships apply, including for multi-day Events.
 * Omitting now computes the audience at Event start without the future-view gate.
 *
 * Whether a User with these Memberships is in the Event's Audience. Only Memberships active on
 * the Event's start date in Europe/Stockholm count. No Targets means every User, Membership or
 * not. Several Targets are OR'ed; inside one, the group and the Voice family
 * are AND'ed, and the Voice family is matched through a Section Membership within the group's
 * scope: a Choir's own Sections, the Section itself, or every Section for any other group.
 */
export function inAudience(memberships: readonly AudienceMembership[], event: AudienceEvent, now?: Date): boolean {
  if (event.targets.length === 0) return true
  const day = eventMembershipDate(event.startsAt)
  const active = memberships.filter(
    (membership) =>
      isActiveOn(membership, day) &&
      (!now || event.startsAt <= now || membership.endDate === null || membership.endDate > eventMembershipDate(now))
  )
  return event.targets.some((target) => matches(target, active))
}

function isActiveOn(membership: AudienceMembership, day: IsoDate) {
  return membership.startDate <= day && (membership.endDate === null || membership.endDate > day)
}

function matches(target: AudienceTarget, active: readonly AudienceMembership[]) {
  const groupOk = target.groupId === null || active.some(({ groupId }) => groupId === target.groupId)
  const voiceOk =
    target.voiceFamily === null ||
    active.some(
      (membership) =>
        membership.groupType === "section" &&
        membership.voice !== null &&
        membership.voice.slice(0, 1) === target.voiceFamily &&
        inScope(membership, target)
    )
  return groupOk && voiceOk
}

function inScope(sectionMembership: AudienceMembership, target: AudienceTarget) {
  if (target.groupId === null) return true
  if (target.groupType === "choir") return sectionMembership.choirId === target.groupId
  if (target.groupType === "section") return sectionMembership.groupId === target.groupId
  return true
}
