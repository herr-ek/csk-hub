import { afterAll, describe, expect, test } from "bun:test"
import {
  cskToday,
  currentOrganisationYear,
  GroupType,
  organisationYearPeriod,
  shiftDate
} from "@csk-hub/shared/core/org-structure"
import { createApiHarness } from "@test/api"
import { and, eq } from "drizzle-orm"
import { group } from "@/core/db/schema/org-structure"
import { listDirectMembersAt, listDirectMemberships } from "../direct-membership"
import { createOrgStructureTestDatabase } from "../test-support"

const database = await createOrgStructureTestDatabase()

const today = cskToday()
const thisYear = currentOrganisationYear(today)

describe.skipIf(!database)("Committees and Other Groups over HTTP", () => {
  const t = database as NonNullable<typeof database>
  afterAll(() => t.drop())
  const h = createApiHarness(t)

  let admin: Awaited<ReturnType<typeof h.signedIn>> | undefined
  async function asAdmin() {
    admin ??= await h.signedIn({ role: "admin", name: "Admin" })
    return admin
  }
  async function post(path: string, body?: unknown) {
    const { cookie } = await asAdmin()
    return h.request(`/api/v1/organisation${path}`, { method: "POST", cookie, body: body ?? {} })
  }
  async function readCommittees(year = thisYear) {
    const { cookie } = await asAdmin()
    const response = await h.request(`/api/v1/organisation/committees?year=${year}`, { cookie })
    expect(response.status).toBe(200)
    return (await response.json()) as {
      year: number
      permissions: { manage: boolean }
      choirs: { name: string }[]
      committees: {
        key: string
        type: string
        groupId: string | null
        name: string | null
        members: { membershipId: string; userId: string }[]
        gaps: { vacant: number; families: string[]; choirs: string[] }
      }[]
    }
  }
  async function expectViolation(response: Response, code: string) {
    expect(response.status).toBe(409)
    expect(await response.json()).toEqual({ code })
  }

  test("several members are added at once, setting up the year, and one is taken out", async () => {
    const [first, second] = [await t.user(), await t.user()]
    const added = await post("/group-members", {
      type: GroupType.WebTeam,
      organisationYear: thisYear,
      userIds: [first, second],
      startDate: organisationYearPeriod(thisYear).startDate
    })
    expect(added.status).toBe(204)
    const read = await readCommittees()
    expect(read).toMatchObject({ year: thisYear, permissions: { manage: true } })
    expect(read.choirs.map(({ name }) => name)).toEqual(["MK", "DK", "KK"])
    const team = read.committees.find(({ type }) => type === GroupType.WebTeam)
    if (!team?.groupId) throw new Error("Expected the year's Web team.")
    expect(team.members.map(({ userId }) => userId).sort()).toEqual([first, second].sort())

    // A membership that has begun ends after its inclusive last day.
    const membershipId = team.members.find(({ userId }) => userId === first)?.membershipId
    expect((await post(`/memberships/${membershipId}/remove`, { lastDay: today })).status).toBe(204)
    const memberships = await listDirectMemberships(t.db, team.groupId)
    expect(memberships.find(({ id }) => id === membershipId)).toMatchObject({ endDate: shiftDate(today, 1) })
  })

  test("a member who has not begun is removed without a trace", async () => {
    const userId = await t.user()
    const startDate = shiftDate(today, 5)
    const year = currentOrganisationYear(startDate)
    const added = await post("/group-members", {
      type: GroupType.Archives,
      organisationYear: year,
      userIds: [userId],
      startDate
    })
    expect(added.status).toBe(204)
    const [archives] = await t.db
      .select()
      .from(group)
      .where(and(eq(group.type, GroupType.Archives), eq(group.organisationYear, year)))
    if (!archives) throw new Error("Expected the year's Archives.")
    const [membership] = await listDirectMemberships(t.db, archives.id)
    expect((await post(`/memberships/${membership?.id}/remove`)).status).toBe(204)
    expect(await listDirectMemberships(t.db, archives.id)).toEqual([])
  })

  test("a request must name its target, a year too far ahead is refused and a Board takes no members", async () => {
    const userId = await t.user()
    expect((await post("/group-members", { userIds: [userId], startDate: today })).status).toBe(400)
    expect(
      (await post("/group-members", { type: GroupType.WebTeam, userIds: [userId], startDate: today })).status
    ).toBe(400)
    expect((await post("/group-members", { groupId: crypto.randomUUID(), userIds: [], startDate: today })).status).toBe(
      400
    )
    const tooFar = thisYear + 2
    await expectViolation(
      await post("/group-members", {
        type: GroupType.Archives,
        organisationYear: tooFar,
        userIds: [userId],
        startDate: organisationYearPeriod(tooFar).startDate
      }),
      "ORGANISATION_YEAR_TOO_FAR_AHEAD"
    )
    await expectViolation(
      await post("/group-members", {
        type: GroupType.Board,
        organisationYear: thisYear,
        userIds: [userId],
        startDate: today
      }),
      "DIRECT_MEMBERSHIP_FORBIDDEN"
    )
  })

  test("a gig group is created, then refilled with joiners, Voice changes and leavers", async () => {
    const choirId = await t.groupId("KK")
    // The type and scope are fixed: forged ones are ignored.
    const created = await post("/gig-groups", {
      name: "Refilled ensemble",
      type: GroupType.Board,
      choirId,
      organisationYear: thisYear + 40
    })
    expect(created.status).toBe(204)
    const [row] = await t.db.select().from(group).where(eq(group.name, "Refilled ensemble"))
    expect(row).toMatchObject({ type: GroupType.GigGroup, choirId: null, organisationYear: null, active: true })
    const groupId = row?.id as string
    const { cookie } = await asAdmin()
    const read = async () => {
      const response = await h.request(`/api/v1/organisation/gig-groups/${groupId}`, { cookie })
      expect(response.status).toBe(200)
      return (await response.json()) as {
        today: string
        permissions: { manage: boolean }
        gigGroup: {
          name: string
          active: boolean
          members: { membershipId: string; userId: string; voice: string }[]
          leader: { positionCode: string; holders: unknown[] }
        }
      }
    }
    const refill = (body: Record<string, unknown>) =>
      post(`/gig-groups/${groupId}/refill`, { date: today, leave: [], voices: [], join: [], ...body })

    const [leaver, joiner] = [await t.singer("S1", "S2"), await t.singer("A1")]
    const started = shiftDate(today, -30)
    const joined = await refill({
      date: started,
      join: [
        { userId: leaver, voice: "S1" },
        { userId: joiner, voice: "A1" }
      ]
    })
    expect(joined.status).toBe(204)
    const membershipId = (await read()).gigGroup.members.find(({ userId }) => userId === leaver)?.membershipId
    expect((await refill({ voices: [{ membershipId, voice: "S2" }] })).status).toBe(204)
    expect(await read()).toMatchObject({
      today,
      permissions: { manage: true },
      gigGroup: { name: "Refilled ensemble", leader: { positionCode: "gigledare", holders: [] } }
    })
    expect((await read()).gigGroup.members).toContainEqual(expect.objectContaining({ userId: leaver, voice: "S2" }))

    // One refused change leaves the whole line-up as it was.
    await expectViolation(
      await refill({ leave: [membershipId], join: [{ userId: await t.user(), voice: "B1" }] }),
      "VOICE_NOT_SUNG_BY_MEMBER"
    )
    expect((await read()).gigGroup.members).toHaveLength(2)
    expect((await refill({ leave: [membershipId] })).status).toBe(204)
    expect(await listDirectMembersAt(t.db, groupId, today)).toMatchObject([{ userId: joiner, voice: "A1" }])
    // Departure keeps the history (ADR 0006).
    expect(await listDirectMembersAt(t.db, groupId, shiftDate(today, -1))).toHaveLength(2)
    expect((await refill({ join: [{ userId: "someone", voice: "B" }] })).status).toBe(400)

    const list = await h.request("/api/v1/organisation/gig-groups", { cookie })
    expect(list.status).toBe(200)
    expect(((await list.json()) as { gigGroups: unknown[] }).gigGroups).toContainEqual({
      id: groupId,
      name: "Refilled ensemble",
      active: true,
      voices: ["A1"]
    })
  })

  test("only a gig group has a gig group page", async () => {
    const { cookie } = await asAdmin()
    for (const id of [crypto.randomUUID(), await t.groupId("KK")]) {
      const response = await h.request(`/api/v1/organisation/gig-groups/${id}`, { cookie })
      expect(response.status).toBe(404)
      expect(await response.json()).toEqual({ code: "NOT_FOUND" })
    }
    expect((await h.request("/api/v1/organisation/gig-groups/not-an-id", { cookie })).status).toBe(400)
  })

  test("an Other Group is created, renamed and archived, keeping its members' history", async () => {
    expect((await post("/groups", { name: " " })).status).toBe(400)
    // The type is fixed: a forged one is ignored.
    expect((await post("/groups", { name: "Other from HTTP", type: GroupType.Board })).status).toBe(204)
    const [row] = await t.db.select().from(group).where(eq(group.name, "Other from HTTP"))
    expect(row).toMatchObject({ type: GroupType.Other, choirId: null, organisationYear: null, active: true })
    const groupId = row?.id as string
    const { cookie } = await asAdmin()
    const rename = (name: string) =>
      h.request(`/api/v1/organisation/groups/${groupId}/name`, { method: "PUT", cookie, body: { name } })
    expect((await rename("")).status).toBe(400)
    expect((await rename("Renamed from HTTP")).status).toBe(204)

    const userId = await t.user()
    expect(
      (await post("/group-members", { groupId, userIds: [userId], startDate: shiftDate(today, -30) })).status
    ).toBe(204)
    expect((await post(`/groups/${groupId}/archive`)).status).toBe(204)
    await expectViolation(await post(`/groups/${groupId}/archive`), "GROUP_ARCHIVED")
    await expectViolation(await post(`/groups/${await t.groupId("KKB")}/archive`), "SECTION_ARCHIVED_WITH_CHOIR")
    const [archived] = await t.db.select().from(group).where(eq(group.id, groupId))
    expect(archived).toMatchObject({ name: "Renamed from HTTP", active: false })
    expect(await listDirectMemberships(t.db, groupId)).toMatchObject([{ userId, endDate: null }])
    expect((await readCommittees()).committees.some((committee) => committee.groupId === groupId)).toBe(false)
  })

  test("a non-Admin is refused every committee, gig group and history operation before their input is read", async () => {
    const member = await h.signedIn()
    const someId = crypto.randomUUID()
    const calls: [string, string][] = [
      ["GET", "/committees"],
      ["POST", "/group-members"],
      ["POST", `/memberships/${someId}/remove`],
      ["POST", "/groups"],
      ["PUT", `/groups/${someId}/name`],
      ["POST", `/groups/${someId}/archive`],
      ["GET", "/gig-groups"],
      ["GET", `/gig-groups/${someId}`],
      ["POST", "/gig-groups"],
      ["POST", `/gig-groups/${someId}/refill`],
      ["GET", `/groups/${someId}/history`],
      ["POST", `/groups/${someId}/memberships`],
      ["PUT", `/memberships/${someId}`],
      ["POST", "/appointments"],
      ["PUT", `/appointments/${someId}`]
    ]
    const groups = await t.db.select().from(group)
    for (const [method, path] of calls) {
      const url = `/api/v1/organisation${path}`
      const body = method === "GET" ? undefined : {}
      const response = await h.request(url, { method, cookie: member.cookie, body })
      expect([path, response.status]).toEqual([path, 403])
      expect(await response.json()).toEqual({ code: "FORBIDDEN" })
      expect((await h.request(url, { method, body })).status).toBe(401)
    }
    expect(await t.db.select().from(group)).toHaveLength(groups.length)
  })
})
