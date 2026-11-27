import { afterAll, beforeEach, describe, expect, test } from "bun:test"
import { GROUP_POLICIES, GroupType, sectionName } from "@csk-hub/shared/core/org-structure"
import { eq, sql } from "drizzle-orm"
import { choir, group, section } from "@/core/db/schema/org-structure"
import { createTestDatabase } from "../../../../test/database"
import { bootstrapOrgStructure } from "."

const database = await createTestDatabase()

describe.skipIf(!database)("org bootstrap", () => {
  const t = database as NonNullable<typeof database>
  afterAll(() => t.drop())
  beforeEach(async () => {
    await t.db.execute(sql`truncate "group", "choir", "section" cascade`)
  })

  const today = "2026-10-22"
  const snapshot = () => t.db.select().from(group).orderBy(group.id)

  test("creates the Choirs with their Sections, the continuing Groups and two years of annual Groups", async () => {
    expect(await bootstrapOrgStructure(t.db, today)).toEqual({ created: true })

    const groups = await t.db.select().from(group)
    const choirs = groups.filter(({ type }) => type === GroupType.Choir)
    expect(choirs.map(({ name }) => name).sort()).toEqual(["DK", "KK", "MK"])
    expect(await t.db.select().from(choir)).toHaveLength(3)
    const sections = await t.db
      .select({ choirId: group.choirId, name: group.name, voice: section.voice })
      .from(section)
      .innerJoin(group, eq(group.id, section.groupId))
    expect(sections.every(({ name }) => name === null)).toBe(true)
    expect(
      sections
        .map(({ choirId, voice }) => sectionName(choirs.find(({ id }) => id === choirId)?.name as string, voice))
        .sort()
    ).toEqual(["DKA1", "DKA2", "DKS1", "DKS2", "KKA", "KKB", "KKS", "KKT", "MKB1", "MKB2", "MKT1", "MKT2"])
    expect(
      groups
        .filter(
          ({ type, organisationYear }) =>
            organisationYear === null && type !== GroupType.Choir && type !== GroupType.Section
        )
        .map(({ type }) => type)
        .sort()
    ).toEqual([GroupType.MemorisationCommittee, GroupType.ParentsMeeting].sort())
    const annualTypes = Object.values(GroupType).filter((type) => GROUP_POLICIES[type].lifetime === "annual")
    expect(annualTypes).toHaveLength(9)
    for (const year of [2026, 2027]) {
      expect(
        groups
          .filter(({ organisationYear }) => organisationYear === year)
          .map(({ type }) => type)
          .sort()
      ).toEqual([...annualTypes].sort())
    }
    expect(groups).toHaveLength(3 + 12 + 2 + 18)
  })

  test("is idempotent", async () => {
    await bootstrapOrgStructure(t.db, today)
    const before = await snapshot()

    expect(await bootstrapOrgStructure(t.db, today)).toEqual({ created: false })
    expect(await snapshot()).toEqual(before)
  })

  test("never recreates an archived, renamed or deleted default, even in a later year", async () => {
    await bootstrapOrgStructure(t.db, today)
    await t.db.update(group).set({ name: "Manskören" }).where(eq(group.name, "MK"))
    await t.db.update(group).set({ active: false }).where(eq(group.name, "DK"))
    await t.db.delete(group).where(eq(group.type, GroupType.ParentsMeeting))
    const before = await snapshot()

    expect(await bootstrapOrgStructure(t.db, "2028-09-01")).toEqual({ created: false })
    expect(await snapshot()).toEqual(before)
  })

  test("two concurrent runs create the defaults once", async () => {
    const results = await Promise.all([bootstrapOrgStructure(t.db, today), bootstrapOrgStructure(t.db, today)])

    expect(results.filter(({ created }) => created)).toHaveLength(1)
    expect(await snapshot()).toHaveLength(35)
  })
})
