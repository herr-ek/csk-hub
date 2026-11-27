import { GroupType, PositionCode } from "@csk-hub/shared/core/org-structure"
import { NAME_MAX_LENGTH } from "@csk-hub/shared/features/org-structure/ui/limits"
import { isVoiceDivision, type VoiceDivision } from "@csk-hub/shared/features/voice/model"
import { z } from "zod"
import { voice } from "@/core/db/schema/voice"

const creatableGroupTypes = Object.values(GroupType).filter(
  (type): type is Exclude<GroupType, GroupType.Choir | GroupType.Section> =>
    type !== GroupType.Choir && type !== GroupType.Section
)

export const fields = {
  id: z.uuid(),
  userId: z.string().trim().min(1),
  name: z.string().trim().min(1).max(NAME_MAX_LENGTH),
  date: z.iso.date(),
  voice: z.enum(voice.enumValues.filter(isVoiceDivision) as [VoiceDivision, ...VoiceDivision[]]),
  voiceFamily: z.enum(["S", "A", "T", "B"]),
  organisationYear: z.coerce.number().int().min(1000).max(9998),
  groupType: z.enum(GroupType),
  positionCode: z.enum(PositionCode),
  /** Choirs and Sections are created only with their Choir. */
  creatableGroupType: z.enum(creatableGroupTypes)
}

export function values(formData: FormData, name: string) {
  return formData.getAll(name).filter((raw): raw is string => typeof raw === "string" && raw.trim() !== "")
}

export function value(formData: FormData, name: string) {
  const raw = formData.get(name)
  return typeof raw === "string" && raw.trim() !== "" ? raw : undefined
}
