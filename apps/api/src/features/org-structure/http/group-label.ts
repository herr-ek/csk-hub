import { GroupType } from "@csk-hub/shared/core/org-structure"
import { VOICES } from "@csk-hub/shared/shared/enum-values"
import { z } from "@hono/zod-openapi"

/** The contract's shape of `GroupLabelParts`, shared by every response that names a Group. */
export const GroupLabelSchema = z
  .object({
    type: z.enum(GroupType),
    name: z.string().nullable(),
    organisationYear: z.number().int().nullable(),
    choirName: z.string().nullable(),
    sectionVoice: z.enum(VOICES).nullable()
  })
  .openapi("GroupLabel", {
    description:
      "What a client needs to name a Group in its own locale: annual Groups are named by type and year, Sections by Choir and Section Voice."
  })
