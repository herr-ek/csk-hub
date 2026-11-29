import { GroupType, ORG_STRUCTURE_VIOLATIONS, PositionCode } from "@csk-hub/shared/core/org-structure"
import { VOICE_DIVISIONS, VOICE_FAMILIES, type VoiceDivision } from "@csk-hub/shared/features/voice/model"
import { VOICES } from "@csk-hub/shared/shared/enum-values"
import { z } from "@hono/zod-openapi"
import { domainErrorResponse } from "@/core/http"
import { GroupLabelSchema } from "./group-label"

/*
 * The contract's names for the organisation read models in `@csk-hub/shared/features/org-structure/model`.
 * Every Admin page response is built from these, so the web app reads each response as those types.
 */

export const GroupTypeSchema = z.enum(GroupType)
export const PositionCodeSchema = z.enum(PositionCode)
export const VoiceSchema = z.enum(VOICES)
export const VoiceDivisionSchema = z.enum(VOICE_DIVISIONS as [VoiceDivision, ...VoiceDivision[]])
export const VoiceFamilySchema = z.enum(VOICE_FAMILIES)

/** A calendar day, `YYYY-MM-DD`. */
export function day() {
  return z.iso.date().openapi({ format: "date" })
}

const IdName = z.object({ id: z.string(), name: z.string() })

export const SingerPlacementSchema = z
  .object({
    membershipId: z.string(),
    choirId: z.string(),
    choirName: z.string(),
    divided: z.boolean().openapi({ description: "Whether the Section sings a division (MK, DK) or a family (KK)." }),
    sectionId: z.string(),
    sectionName: z.string(),
    voice: VoiceDivisionSchema,
    choirSince: day().openapi({ description: "When they joined the Choir; a Voice change does not restart it." }),
    startDate: day(),
    endDate: day().nullable().openapi({ description: "The first day of a planned change away from it." })
  })
  .openapi("SingerPlacement")

export const PersonSchema = z
  .object({
    id: z.string(),
    name: z.string(),
    choirs: z.array(z.object({ id: z.string(), name: z.string(), since: day() })),
    placements: z.array(SingerPlacementSchema),
    planned: z.array(SingerPlacementSchema),
    voices: z.array(VoiceDivisionSchema).openapi({ description: "Declared or sung in a Section." })
  })
  .openapi("OrganisationPerson", {
    description: "An active User as the Admin pages' pickers and rosters show them. Sorted by name."
  })

export const ChoirStructureSchema = z
  .object({ id: z.string(), name: z.string(), sections: z.array(IdName.extend({ voice: VoiceSchema })) })
  .openapi("ChoirStructure", { description: "An active Choir and its Sections, highest Voice first." })

export const SlotHolderSchema = z
  .object({
    appointmentId: z.string(),
    userId: z.string(),
    name: z.string(),
    inactive: z.boolean(),
    startDate: day(),
    endDate: day().nullable().openapi({ description: "Exclusive." })
  })
  .openapi("SlotHolder")

export const PositionSlotSchema = z
  .object({
    key: z.string(),
    positionCode: PositionCodeSchema,
    contextType: GroupTypeSchema,
    contextGroupId: z
      .string()
      .nullable()
      .openapi({ description: "Null for an annual Group whose year is not set up yet." }),
    choir: IdName.nullable(),
    section: IdName.nullable(),
    organisationYear: z.int().nullable(),
    holders: z.array(SlotHolderSchema).openapi({ description: "Earliest first." })
  })
  .openapi("PositionSlot", { description: "One Position in its context, vacant or held." })

export const RosterMemberSchema = z
  .object({
    membershipId: z.string(),
    userId: z.string(),
    name: z.string(),
    voice: VoiceDivisionSchema.nullable(),
    voiceFamily: VoiceFamilySchema.nullable(),
    choirs: z.array(IdName),
    startDate: day(),
    endDate: day().nullable().openapi({ description: "Exclusive." })
  })
  .openapi("RosterMember")

export const CommitteeSchema = z
  .object({
    key: z.string().openapi({ description: "The Group type, or an Other Group's id." }),
    type: GroupTypeSchema,
    groupId: z.string().nullable().openapi({ description: "Null while the year's Group is not set up." }),
    name: z.string().nullable().openapi({ description: "Null for a committee named by its type." }),
    organisationYear: z.int().nullable().openapi({ description: "Null for an ongoing Group." }),
    members: z.array(RosterMemberSchema),
    slots: z.array(PositionSlotSchema).openapi({ description: "The Positions that grant the committee." }),
    gaps: z.object({ vacant: z.int(), families: z.array(z.string()), choirs: z.array(z.string()) })
  })
  .openapi("CommitteeOverview")

export const GigGroupSchema = z
  .object({
    id: z.string(),
    name: z.string(),
    active: z.boolean(),
    members: z.array(RosterMemberSchema).openapi({ description: "Current and planned." }),
    leader: PositionSlotSchema
  })
  .openapi("GigGroup")

export const GigGroupSummarySchema = z
  .object({
    id: z.string(),
    name: z.string(),
    active: z.boolean(),
    voices: z.array(VoiceDivisionSchema).openapi({ description: "Of those singing in it today." })
  })
  .openapi("GigGroupSummary")

const HistoryTenureFields = {
  id: z.string(),
  userId: z.string(),
  name: z.string(),
  positionCode: PositionCodeSchema,
  contextGroupId: z.string(),
  organisationYear: z.int().nullable(),
  startDate: day(),
  endDate: day().nullable().openapi({ description: "Exclusive." })
}

export const HistoryTenureSchema = z.object(HistoryTenureFields).openapi("HistoryTenure")

export const GroupHistoryFields = {
  group: z.object({
    id: z.string(),
    label: GroupLabelSchema,
    type: GroupTypeSchema,
    active: z.boolean(),
    organisationYear: z.int().nullable()
  }),
  sectionVoice: VoiceSchema.nullable(),
  memberships: z.array(
    z
      .object({
        id: z.string(),
        userId: z.string(),
        groupId: z.string(),
        name: z.string(),
        startDate: day(),
        endDate: day().nullable().openapi({ description: "Exclusive." }),
        voice: VoiceDivisionSchema.nullable(),
        voiceFamily: VoiceFamilySchema.nullable()
      })
      .openapi("HistoryMembership")
  ),
  appointments: z.array(HistoryTenureSchema).openapi({ description: "Positions held in this Group." }),
  granted: z
    .array(z.object({ ...HistoryTenureFields, contextLabel: GroupLabelSchema }).openapi("GrantedTenure"))
    .openapi({ description: "Held elsewhere, with Membership here." }),
  contexts: z
    .array(z.object({ id: z.string(), organisationYear: z.int().nullable(), label: GroupLabelSchema }))
    .openapi({ description: "The Groups a record could belong to instead of this one." }),
  placementSections: z
    .array(z.object({ id: z.string(), active: z.boolean(), voice: VoiceSchema, label: GroupLabelSchema }))
    .openapi({ description: "The Sections of this Section's Choir, archived ones included." }),
  years: z.array(z.int()).openapi({ description: "For a Choir's annual Positions, newest first." }),
  positionCodes: z.array(PositionCodeSchema),
  people: z.array(PersonSchema)
}

export const HelperNoticesSchema = z
  .record(z.string(), z.array(z.object({ userId: z.string(), type: GroupTypeSchema })))
  .openapi("HelperNotices", {
    description: "By Position key: who would stop being a Helper, and where, by taking that Position."
  })

export const DependentAppointmentSchema = z
  .object({
    userId: z.string(),
    positionCode: PositionCodeSchema,
    contextGroupId: z.string(),
    contextType: GroupTypeSchema,
    choirId: z.string().nullable()
  })
  .openapi("DependentAppointment", {
    description: "A current or planned appointment that ends with a singer's place in their Choir or Section."
  })

export const OrganisationPermissionsSchema = z
  .object({ manage: z.boolean().openapi({ description: "May change the organisation." }) })
  .openapi("OrganisationPermissions", { description: "UI hints; every operation checks again." })

/** The fields of a year-by-year page. */
export const yearContextFields = {
  today: day(),
  years: z.array(z.int()).openapi({ description: "The years to step through, oldest first." }),
  currentYear: z.int(),
  year: z.int().openapi({ description: "The year shown: the one asked for when it can be stepped to." }),
  setUp: z.boolean().openapi({ description: "Whether the year's annual Groups exist yet." }),
  people: z.array(PersonSchema)
}

export const organisationViolations = {
  ...domainErrorResponse("OrgStructureViolation", ORG_STRUCTURE_VIOLATIONS),
  description: "An organisation rule refused the change; nothing was saved."
}
