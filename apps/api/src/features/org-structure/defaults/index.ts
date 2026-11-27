import {
  cskToday,
  currentOrganisationYear,
  GROUP_POLICIES,
  GroupType,
  type IsoDate
} from "@csk-hub/shared/core/org-structure"
import type { Voice } from "@csk-hub/shared/features/voice/model"
import { sql } from "drizzle-orm"
import { group } from "@/core/db/schema/org-structure"
import { createOrganisationGroup } from "../appointments"
import type { OrgStructureDatabase } from "../operation"
import { createChoir } from "../structure"

const CHOIRS: { name: string; voices: Voice[] }[] = [
  { name: "MK", voices: ["T1", "T2", "B1", "B2"] },
  { name: "DK", voices: ["S1", "S2", "A1", "A2"] },
  { name: "KK", voices: ["S", "A", "T", "B"] }
]

const CONTINUING_GROUPS = [GroupType.ParentsMeeting, GroupType.MemorisationCommittee] as const

/**
 * Creates the default org structure in a new environment: the Choirs with their Sections, the
 * continuing Groups and the annual Groups of the current and following Organisational year. These
 * are editable data that Admins own afterwards, so with any Group present it creates nothing and
 * never brings back one that was renamed, archived or deleted. Later years are set up by the
 * commands that first fill them.
 */
export function bootstrapOrgStructure(database: OrgStructureDatabase, today: IsoDate = cskToday()) {
  return database.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('org-structure:bootstrap'))`)
    const [existing] = await tx.select({ id: group.id }).from(group).limit(1)
    if (existing) return { created: false }

    for (const { name, voices } of CHOIRS) {
      must(await createChoir(tx, { name, sections: voices.map((voice) => ({ voice })) }))
    }
    for (const type of CONTINUING_GROUPS) must(await createOrganisationGroup(tx, { type }, today))
    const year = currentOrganisationYear(today)
    for (const organisationYear of [year, year + 1]) {
      for (const type of Object.values(GroupType)) {
        if (GROUP_POLICIES[type].lifetime !== "annual") continue
        must(
          await createOrganisationGroup(
            tx,
            { type: type as Exclude<GroupType, GroupType.Choir | GroupType.Section>, organisationYear },
            today
          )
        )
      }
    }
    return { created: true }
  })
}

function must(result: { success: boolean; error?: string }) {
  if (!result.success) throw new Error(`The default org structure could not be created: ${result.error}`)
}
