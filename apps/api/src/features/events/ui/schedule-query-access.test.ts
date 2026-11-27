import { afterAll, describe, expect, mock, test } from "bun:test"
import { AUTHORIZATION_DENIED, AuthorizationDeniedError, createAuthorization } from "@/core/authz/authorization"
import { createEventsTestDatabase } from "../test-support"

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

const { getRehearsalSchedule } = await import("./schedule/query")

describe.skipIf(!database)("Rehearsal schedule at its protected read", () => {
  const t = database as NonNullable<typeof database>
  afterAll(t.drop)

  // There is one Board group a year, and one Chair in it, so the suite shares its Board member.
  let chair: string | undefined
  async function boardMember() {
    if (!chair) {
      chair = await t.user("Board member")
      await t.representative(chair, await t.group("board"))
    }
    return chair
  }

  test("only Admins and current Board Position holders reach the tool", async () => {
    const choir = await t.choir()
    viewer = null
    await expect(getRehearsalSchedule({ when: "upcoming" }, new Date())).rejects.toBeInstanceOf(
      AuthorizationDeniedError
    )

    for (const type of ["gig-group", "choir"] as const) {
      const holder = await t.user()
      await t.representative(holder, type === "choir" ? choir : await t.group(type))
      viewer = holder
      await expect(getRehearsalSchedule({ when: "upcoming" }, new Date())).rejects.toBeInstanceOf(
        AuthorizationDeniedError
      )
    }

    viewer = await boardMember()
    expect((await getRehearsalSchedule({ when: "upcoming" }, new Date())).rehearsals).toBeArray()
  })
})
