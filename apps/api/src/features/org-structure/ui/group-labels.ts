import type { GroupLabelInput, GroupType } from "@csk-hub/shared/core/org-structure"
import { eq, inArray } from "drizzle-orm"
import { alias } from "drizzle-orm/pg-core"
import type { Database } from "@/core/db"
import { group, section } from "@/core/db/schema/org-structure"

export type GroupLabelParts = Required<GroupLabelInput>

async function readLabelParts(database: Database, ids?: readonly string[]) {
  const choir = alias(group, "label_owning_choir")
  const rows = await database
    .select({
      id: group.id,
      type: group.type,
      name: group.name,
      organisationYear: group.organisationYear,
      choirName: choir.name,
      sectionVoice: section.voice
    })
    .from(group)
    .leftJoin(choir, eq(choir.id, group.choirId))
    .leftJoin(section, eq(section.groupId, group.id))
    .where(ids ? inArray(group.id, [...ids]) : undefined)
  return new Map(
    rows.map(({ id, type, ...parts }): [string, GroupLabelParts] => [id, { type: type as GroupType, ...parts }])
  )
}

/**
 * What a client needs to name each Group in its own locale with `formatGroupLabel`, keyed by
 * Group ID. Annual Groups have no stored name; their label comes from the type and year.
 */
export async function listGroupLabelParts(database: Database, ids: readonly string[]) {
  if (!ids.length) return new Map<string, GroupLabelParts>()
  return readLabelParts(database, ids)
}
