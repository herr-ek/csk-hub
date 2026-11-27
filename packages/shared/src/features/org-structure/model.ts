import type { CommitteeType, GroupType, IsoDate, PositionCode } from "../../core/org-structure"
import type { Voice, VoiceDivision, VoiceFamily } from "../voice/model"
import type { Placement } from "./roster"

/**
 * The organisation as the Admin pages read it. The API builds these, its contract describes them,
 * and the web app reads its responses as them, so both sides keep one spelling of the shared enums.
 */

export type SingerPlacement = Placement & {
  membershipId: string
  sectionId: string
  sectionName: string
  startDate: IsoDate
  /** The first day of a planned change away from this placement. */
  endDate: IsoDate | null
}

export type Person = {
  id: string
  name: string
  choirs: { id: string; name: string; since: IsoDate }[]
  placements: SingerPlacement[]
  planned: SingerPlacement[]
  /** Declared or sung in a Section. */
  voices: VoiceDivision[]
}

export type ChoirStructure = { id: string; name: string; sections: { id: string; name: string; voice: Voice }[] }

export type SlotHolder = {
  appointmentId: string
  userId: string
  name: string
  inactive: boolean
  startDate: IsoDate
  endDate: IsoDate | null
}

export type PositionSlot = {
  key: string
  positionCode: PositionCode
  contextType: GroupType
  /** Null for an annual Group that its year has not been set up with yet. */
  contextGroupId: string | null
  choir: { id: string; name: string } | null
  section: { id: string; name: string } | null
  organisationYear: number | null
  holders: SlotHolder[]
}

/** Who would stop being a Helper, and where, by the key of the Position they would take. */
export type HelperNotices = Record<string, { userId: string; type: GroupType }[]>

/** A current or planned appointment that ends with a singer's place in their Choir or Section. */
export type DependentAppointment = {
  userId: string
  positionCode: PositionCode
  contextGroupId: string
  contextType: GroupType
  choirId: string | null
}

export type RosterMember = {
  membershipId: string
  userId: string
  name: string
  voice: VoiceDivision | null
  voiceFamily: VoiceFamily | null
  choirs: { id: string; name: string }[]
  startDate: IsoDate
  endDate: IsoDate | null
}

export type Committee = {
  /** The Group type, or the Group's id for an Other Group. */
  key: string
  type: CommitteeType | GroupType.Other
  groupId: string | null
  name: string | null
  organisationYear: number | null
  members: RosterMember[]
}

/** The year a year-by-year page shows, and the years it can step to. */
export type YearContext = {
  today: IsoDate
  years: number[]
  currentYear: number
  year: number
  /** Whether the year's annual Groups exist yet. */
  setUp: boolean
}
