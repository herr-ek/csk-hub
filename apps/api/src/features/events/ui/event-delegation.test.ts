import { afterAll, describe, expect, mock, test } from "bun:test"
import { eq, sql } from "drizzle-orm"
import { AUTHORIZATION_DENIED, AuthorizationDeniedError, createAuthorization } from "@/core/authz/authorization"
import { user } from "@/core/db/schema/auth"
import { event } from "@/core/db/schema/events"
import { directMembership, positionAppointment } from "@/core/db/schema/org-structure"
import { archiveGroup, endAppointment, endMembership } from "@/features/org-structure"
import { createEvent } from "../events"
import { createEventsTestDatabase, eventInput, expectSuccess } from "../test-support"

mock.module("@/core/i18n/server", () => ({ getTranslations: async () => (key: string) => key }))

const database = await createEventsTestDatabase()
let viewer: string | null = null
const access = database
  ? createAuthorization({
      database: database.db,
      readSession: async () => (viewer ? { user: { id: viewer } } : null)
    })
  : undefined
mock.module("@/core/authz", () => ({
  AUTHORIZATION_DENIED,
  AuthorizationDeniedError,
  requirePermission: access?.requirePermission,
  forCurrentRequest: access?.forCurrentRequest
}))
mock.module("@/core/db", () => ({ db: database?.db }))
const { withEventPermission } = await import("../access")
const { getEventEditor, getEventFormOptions } = await import("./editor/query")
const { listManagedEvents } = await import("./list/query")
const { listLocations } = await import("./locations/query")
describe.skipIf(!database)("Event delegation at protected reads and writes", () => {
  const t = database as NonNullable<typeof database>
  afterAll(t.drop)

  test("anonymous reads fail without route guards", async () => {
    viewer = null
    await expect(listManagedEvents({ when: "upcoming" }, new Date())).rejects.toBeInstanceOf(AuthorizationDeniedError)
    await expect(getEventFormOptions()).rejects.toBeInstanceOf(AuthorizationDeniedError)
    expect(await getEventEditor(crypto.randomUUID())).toBeNull()
  })

  test("exact organiser delegation covers reads; targets and creator confer no authority", async () => {
    const holder = await t.user()
    const stranger = await t.user()
    const organiser = await t.group("board")
    const otherGroup = await t.group("gig-group")
    const choir = await t.choir()
    await t.representative(holder, organiser)
    await t.representative(holder, choir)
    const owned = expectSuccess(
      await createEvent(t.db, { ...eventInput({ organiserGroupId: organiser }), createdBy: stranger })
    )
    const foreign = expectSuccess(
      await createEvent(t.db, {
        ...eventInput({ organiserGroupId: otherGroup, targets: [{ groupId: organiser, voiceFamily: null }] }),
        createdBy: holder
      })
    )
    const choirEvent = expectSuccess(
      await createEvent(t.db, { ...eventInput({ organiserGroupId: choir }), createdBy: holder })
    )
    const unowned = expectSuccess(await createEvent(t.db, { ...eventInput(), createdBy: holder }))
    viewer = holder
    const rows = await listManagedEvents({ when: "upcoming" }, new Date("2020-01-01"))
    expect(rows.map(({ id }) => id)).toEqual([owned.id])
    expect(await getEventEditor(owned.id)).toMatchObject({ id: owned.id })
    for (const id of [foreign.id, choirEvent.id, unowned.id]) {
      expect(await getEventEditor(id)).toBeNull()
    }
    const options = await getEventFormOptions()
    expect(options.organiserGroups.map(({ id }) => id)).toEqual([organiser])
    expect(options.users.length).toBeGreaterThan(0)
    expect(options.users.every((entry) => !("email" in entry))).toBe(true)
    await expect(listLocations()).rejects.toBeInstanceOf(AuthorizationDeniedError)
    viewer = stranger
    expect(await listManagedEvents({ when: "upcoming" }, new Date("2020-01-01"))).toEqual([])
  })

  test("Event authorization locks serialize with departure, Position termination, archival and organiser reassignment", async () => {
    const holder = await t.user()
    const organiser = await t.group("gig-group")
    const positionId = await t.representative(holder, organiser)
    const stored = expectSuccess(
      await createEvent(t.db, { ...eventInput({ organiserGroupId: organiser }), createdBy: holder })
    )
    viewer = holder
    await withEventPermission("event.update", stored.id, undefined, async () => {
      for (const operation of [
        (tx: Parameters<Parameters<typeof t.db.transaction>[0]>[0]) =>
          endAppointment(tx, { appointmentId: positionId, endDate: "2026-11-16" }),
        (tx: Parameters<Parameters<typeof t.db.transaction>[0]>[0]) =>
          endMembership(tx, { userId: holder, groupId: organiser, endDate: "2026-11-16" }),
        (tx: Parameters<Parameters<typeof t.db.transaction>[0]>[0]) => archiveGroup(tx, organiser),
        (tx: Parameters<Parameters<typeof t.db.transaction>[0]>[0]) =>
          tx.update(event).set({ organiserGroupId: null }).where(eq(event.id, stored.id))
      ]) {
        await expect(
          t.db.transaction(async (tx) => {
            await tx.execute(sql`SET LOCAL lock_timeout = '100ms'`)
            return operation(tx)
          })
        ).rejects.toMatchObject({ cause: { code: "55P03" } })
      }
    })
    expect(await endAppointment(t.db, { appointmentId: positionId, endDate: "2026-11-16" })).toMatchObject({
      success: true
    })
    expect(await getEventEditor(stored.id)).toBeNull()
  })

  test("departure, handover, archival and User deactivation remove delegated authority", async () => {
    const holder = await t.user()
    const organiser = await t.group("gig-group")
    await t.representative(holder, organiser)
    const stored = expectSuccess(
      await createEvent(t.db, { ...eventInput({ organiserGroupId: organiser }), createdBy: holder })
    )
    viewer = holder
    expect(await getEventEditor(stored.id)).toMatchObject({ id: stored.id })
    await t.db.update(positionAppointment).set({ endDate: "2026-11-16" }).where(eq(positionAppointment.userId, holder))
    expect(await getEventEditor(stored.id)).toBeNull()
    await t.db.update(positionAppointment).set({ endDate: null }).where(eq(positionAppointment.userId, holder))
    expect(await endMembership(t.db, { userId: holder, groupId: organiser, endDate: "2026-11-16" })).toMatchObject({
      success: false,
      error: "membership-dependency"
    })
    expect(await getEventEditor(stored.id)).toMatchObject({ id: stored.id })
    await t.db.update(positionAppointment).set({ endDate: "2026-11-16" }).where(eq(positionAppointment.userId, holder))
    expect(await endMembership(t.db, { userId: holder, groupId: organiser, endDate: "2026-11-16" })).toMatchObject({
      success: true
    })
    expect(await getEventEditor(stored.id)).toBeNull()
    await t.db.update(directMembership).set({ endDate: null }).where(eq(directMembership.userId, holder))
    await t.db.update(positionAppointment).set({ endDate: null }).where(eq(positionAppointment.userId, holder))
    await t.archiveGroup(organiser)
    expect(await getEventEditor(stored.id)).toBeNull()
    const admin = await t.user()
    await t.db.update(user).set({ role: "admin" }).where(eq(user.id, admin))
    viewer = admin
    expect(await getEventEditor(stored.id)).toMatchObject({ id: stored.id })
    expect(await getEventFormOptions()).toMatchObject({
      users: expect.arrayContaining([expect.objectContaining({ email: expect.any(String) })])
    })
    await t.db.update(user).set({ banned: true }).where(eq(user.id, admin))
    await expect(getEventFormOptions()).rejects.toBeInstanceOf(AuthorizationDeniedError)
  })
})
