import { afterAll, describe, expect, test } from "bun:test"
import {
  cskToday,
  currentOrganisationYear,
  GroupType,
  organisationYearPeriod,
  PositionCode,
  shiftDate
} from "@csk-hub/shared/core/org-structure"
import { createApiHarness } from "@test/api"
import { eq } from "drizzle-orm"
import { directMembership } from "@/core/db/schema/org-structure"
import {
  appointPosition,
  listAppointmentsForGroup,
  listAppointmentsOfUser,
  listEffectiveMembersAt
} from "../appointments"
import {
  addDirectMembership,
  endDirectMembership,
  listDirectMembersAt,
  listDirectMemberships
} from "../direct-membership"
import { listOrganisationGroups, prepareOrganisationYear } from "../group-management"
import { placeSinger } from "../membership"
import { archiveGroup, createChoir } from "../structure"
import { createOrgStructureTestDatabase, expectSuccess } from "../test-support"

const database = await createOrgStructureTestDatabase()

const today = cskToday()
const thisYear = currentOrganisationYear(today)
/** A finished year, so its records are history whenever the tests run. */
const pastYear = thisYear - 2
const past = organisationYearPeriod(pastYear)
const inPast = (monthDay: string, offset = 0) => `${pastYear + offset}-${monthDay}`

describe.skipIf(!database)("Group history over HTTP", () => {
  const t = database as NonNullable<typeof database>
  afterAll(() => t.drop())
  const h = createApiHarness(t)

  let admin: Awaited<ReturnType<typeof h.signedIn>> | undefined
  async function asAdmin() {
    admin ??= await h.signedIn({ role: "admin", name: "Admin" })
    return admin
  }
  async function send(method: "POST" | "PUT", path: string, body: unknown) {
    const { cookie } = await asAdmin()
    return h.request(`/api/v1/organisation${path}`, { method, cookie, body })
  }
  async function expectViolation(response: Response, code: string) {
    expect(response.status).toBe(409)
    expect(await response.json()).toEqual({ code })
  }
  type Label = { type: string; name: string | null; organisationYear: number | null }
  async function readHistory(groupId: string) {
    const { cookie } = await asAdmin()
    const response = await h.request(`/api/v1/organisation/groups/${groupId}/history`, { cookie })
    expect(response.status).toBe(200)
    return (await response.json()) as {
      today: string
      permissions: { manage: boolean }
      group: { id: string; label: Label; type: string; active: boolean; organisationYear: number | null }
      sectionVoice: string | null
      memberships: Record<string, unknown>[]
      appointments: { userId: string; contextGroupId: string }[]
      granted: { userId: string; contextGroupId: string; contextLabel: Label }[]
      contexts: { id: string; organisationYear: number | null; label: Label }[]
      placementSections: { id: string; active: boolean; voice: string; label: Label }[]
      years: number[]
      positionCodes: string[]
      people: { name: string }[]
    }
  }
  async function groupOfYear(type: GroupType, year: number) {
    expectSuccess(await prepareOrganisationYear(t.db, year))
    const groups = await listOrganisationGroups(t.db, organisationYearPeriod(year).startDate)
    const found = groups.find((row) => row.type === type && row.organisationYear === year)
    if (!found) throw new Error(`Expected the ${type} of ${year}.`)
    return found.id
  }

  test("a Group's history separates its own tenures from those that grant it, and names Groups by their parts", async () => {
    const board = await groupOfYear(GroupType.Board, pastYear)
    const recruitment = await groupOfYear(GroupType.RecruitmentCommittee, pastYear)
    const userId = await t.user("Vice chair")
    expectSuccess(
      await appointPosition(t.db, {
        userId,
        positionCode: PositionCode.ViceChair,
        contextGroupId: board,
        startDate: past.startDate
      })
    )
    const own = await readHistory(board)
    expect(own).toMatchObject({
      today,
      permissions: { manage: true },
      group: {
        id: board,
        type: GroupType.Board,
        organisationYear: pastYear,
        label: { type: GroupType.Board, name: null, organisationYear: pastYear }
      },
      appointments: [{ userId }],
      granted: []
    })
    expect(own.positionCodes).toContain(PositionCode.ViceChair)
    expect(own.contexts).toContainEqual(expect.objectContaining({ id: board, organisationYear: pastYear }))
    const granted = await readHistory(recruitment)
    expect(granted.appointments).toEqual([])
    expect(granted.granted).toMatchObject([
      { userId, contextGroupId: board, contextLabel: { type: GroupType.Board, organisationYear: pastYear } }
    ])
    expect(own.people.map(({ name }) => name)).toContain("Vice chair")
  })

  test("a missing Group has no history", async () => {
    const { cookie } = await asAdmin()
    const response = await h.request(`/api/v1/organisation/groups/${crypto.randomUUID()}/history`, { cookie })
    expect(response.status).toBe(404)
    expect(await response.json()).toEqual({ code: "NOT_FOUND" })
    expect((await h.request("/api/v1/organisation/groups/not-an-id/history", { cookie })).status).toBe(400)
  })

  test("a membership is recorded and corrected with inclusive dates; a refused correction changes nothing", async () => {
    const archives = await groupOfYear(GroupType.Archives, pastYear)
    const userId = await t.user("Archivist")
    const recorded = await send("POST", `/groups/${archives}/memberships`, {
      userId,
      startDate: inPast("09-01"),
      lastDay: inPast("06-30", 1)
    })
    expect(recorded.status).toBe(204)
    expect(await listDirectMembersAt(t.db, archives, inPast("06-30", 1))).toMatchObject([{ userId }])
    const [membership] = await listDirectMemberships(t.db, archives)
    const correct = (startDate: string, lastDay: string) =>
      send("PUT", `/memberships/${membership?.id}`, { groupId: archives, startDate, lastDay })
    expect((await correct(inPast("10-01"), inPast("05-31", 1))).status).toBe(204)
    await expectViolation(await correct(inPast("10-01"), inPast("07-01", 1)), "PERIOD_CONFLICT")
    expect(await listDirectMemberships(t.db, archives)).toMatchObject([
      { id: membership?.id, startDate: inPast("10-01"), endDate: inPast("06-01", 1) }
    ])
    // The record keeps the person visible, without their email.
    const [shown] = (await readHistory(archives)).memberships
    expect(shown).toMatchObject({ id: membership?.id, userId, name: "Archivist" })
    expect(shown).not.toHaveProperty("email")
  })

  test("a Board takes no recorded members, and a gig membership needs a Voice without moving a Section", async () => {
    const board = await groupOfYear(GroupType.Board, pastYear)
    await expectViolation(
      await send("POST", `/groups/${board}/memberships`, { userId: await t.user(), startDate: past.startDate }),
      "DIRECT_MEMBERSHIP_FORBIDDEN"
    )
    expect(await t.db.select().from(directMembership).where(eq(directMembership.groupId, board))).toEqual([])

    const created = await send("POST", "/gig-groups", { name: "History ensemble" })
    expect(created.status).toBe(204)
    const gigGroup = await t.groupId("History ensemble")
    const userId = await t.singer("B1")
    const sectionId = await t.groupId("KKB")
    const from = shiftDate(today, -60)
    expectSuccess(await placeSinger(t.db, { choirId: await t.groupId("KK"), userId, voice: "B2", startDate: from }))
    const record = (body: Record<string, unknown>) =>
      send("POST", `/groups/${gigGroup}/memberships`, { userId, startDate: from, ...body })
    await expectViolation(await record({}), "INVALID_MEMBERSHIP_VOICE")
    expect((await record({ voice: "B9" })).status).toBe(400)
    expect((await record({ voice: "B1" })).status).toBe(204)
    expect(await listEffectiveMembersAt(t.db, gigGroup, today)).toMatchObject([{ userId, voice: "B1" }])
    expect(await listEffectiveMembersAt(t.db, sectionId, today)).toMatchObject([{ userId, voice: "B2" }])
  })

  test("a past placement can be corrected into an archived sibling Section, a future one cannot", async () => {
    expectSuccess(
      await createChoir(t.db, {
        name: "ArchivedChoir",
        sections: [{ voice: "S" }, { voice: "A" }, { voice: "T" }, { voice: "B" }]
      })
    )
    const choirId = await t.groupId("ArchivedChoir")
    const source = await t.groupId("ArchivedChoirS")
    const destination = await t.groupId("ArchivedChoirB")
    const userId = await t.user("Historical placement")
    const membership = expectSuccess(
      await addDirectMembership(t.db, {
        userId,
        groupId: source,
        voice: "S1",
        startDate: "2020-01-01",
        endDate: "2020-07-01"
      })
    )
    expectSuccess(await archiveGroup(t.db, choirId))
    const history = await readHistory(source)
    expect(history.sectionVoice).toBe("S")
    expect(history.placementSections).toHaveLength(4)
    expect(history.placementSections).toContainEqual(
      expect.objectContaining({
        id: destination,
        active: false,
        voice: "B",
        label: expect.objectContaining({ choirName: "ArchivedChoir", sectionVoice: "B" })
      })
    )
    const correct = (startDate: string, lastDay: string) =>
      send("PUT", `/memberships/${membership.id}`, { groupId: destination, startDate, lastDay, voice: "B1" })
    expect((await correct("2020-01-01", "2020-06-30")).status).toBe(204)
    const corrected = { groupId: destination, voice: "B1", startDate: "2020-01-01", endDate: "2020-07-01" }
    expect(await listDirectMemberships(t.db, destination)).toMatchObject([corrected])
    await expectViolation(await correct(shiftDate(today, 30), shiftDate(today, 60)), "GROUP_ARCHIVED")
    expect(await listDirectMemberships(t.db, destination)).toMatchObject([corrected])
  })

  test("annual tenures are recorded and corrected within their year, without replacing anyone", async () => {
    const board = await groupOfYear(GroupType.Board, pastYear)
    const [first, next] = [await t.user(), await t.user()]
    const tenure = {
      positionCode: PositionCode.Chair,
      contextGroupId: board,
      organisationYear: pastYear,
      startDate: inPast("08-01"),
      lastDay: inPast("06-30", 1)
    }
    expect((await send("POST", "/appointments", { ...tenure, userId: first })).status).toBe(204)
    await expectViolation(
      await send("POST", "/appointments", { ...tenure, userId: next, startDate: inPast("02-01", 1) }),
      "POSITION_TAKEN"
    )
    const [recorded] = (await listAppointmentsOfUser(t.db, first)).filter(
      ({ positionCode }) => positionCode === PositionCode.Chair
    )
    const correct = (body: Record<string, unknown>) =>
      send("PUT", `/appointments/${recorded?.id}`, { ...tenure, userId: next, ...body })
    expect((await correct({ lastDay: inPast("01-31", 1) })).status).toBe(204)
    expect((await listAppointmentsOfUser(t.db, first)).map(({ positionCode }) => positionCode)).toEqual([])
    const corrected = await listAppointmentsOfUser(t.db, next)
    expect(corrected).toMatchObject([{ id: recorded?.id, endDate: inPast("02-01", 1) }])
    for (const body of [{ lastDay: inPast("07-01", 1) }, { lastDay: undefined }, { organisationYear: undefined }])
      await expectViolation(await correct(body), "PERIOD_CONFLICT")
    expect(await listAppointmentsOfUser(t.db, next)).toEqual(corrected)
  })

  test("fluid tenures are corrected without changing singer Membership, and a refused edit is atomic", async () => {
    const choir = await t.groupId("MK")
    const otherChoir = await t.groupId("DK")
    const userId = await t.user()
    expectSuccess(await addDirectMembership(t.db, { userId, groupId: choir, startDate: inPast("01-01") }))
    // A year is ignored for a fluid Position.
    expect(
      (
        await send("POST", "/appointments", {
          userId,
          positionCode: PositionCode.Conductor,
          contextGroupId: choir,
          organisationYear: pastYear,
          startDate: inPast("06-15")
        })
      ).status
    ).toBe(204)
    const [appointment] = await listAppointmentsForGroup(t.db, choir)
    expect(appointment).toMatchObject({ positionCode: PositionCode.Conductor, endDate: null })
    const correct = (body: Record<string, unknown>) =>
      send("PUT", `/appointments/${appointment?.id}`, {
        userId,
        positionCode: PositionCode.MusicLibrarian,
        contextGroupId: choir,
        startDate: inPast("07-01"),
        ...body
      })
    expect((await correct({})).status).toBe(204)
    const librarian = { userId, positionCode: PositionCode.MusicLibrarian, startDate: inPast("07-01"), endDate: null }
    expect(await listAppointmentsForGroup(t.db, choir)).toMatchObject([librarian])
    await expectViolation(
      await correct({ positionCode: PositionCode.Conductor, contextGroupId: otherChoir }),
      "MEMBERSHIP_DEPENDENCY"
    )
    expect(await listAppointmentsForGroup(t.db, choir)).toMatchObject([librarian])

    const [member] = await listDirectMemberships(t.db, choir).then((rows) =>
      rows.filter((row) => row.userId === userId)
    )
    expect(await endDirectMembership(t.db, { membershipId: member?.id as string, endDate: inPast("08-01") })).toEqual({
      success: false,
      error: "membership-dependency"
    })
    expect((await correct({ lastDay: inPast("12-31") })).status).toBe(204)
    expect(await listDirectMemberships(t.db, choir)).toContainEqual(
      expect.objectContaining({ id: member?.id, endDate: null })
    )
  })
})
