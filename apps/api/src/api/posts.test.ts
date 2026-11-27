import { afterAll, beforeAll, describe, expect, test } from "bun:test"
import {
  cskToday,
  currentOrganisationYear,
  GroupType,
  organisationYearPeriod,
  PositionCode
} from "@csk-hub/shared/core/org-structure"
import { createApiHarness } from "@test/api"
import { createTestDatabase } from "@test/database"
import { choir, directMembership, group, positionAppointment } from "@/core/db/schema/org-structure"
import { listNewsFeed as listNewsFeedRequest } from "../../../web/src/core/api-client/generated"

const database = await createTestDatabase()
const today = cskToday()
const organisationYear = currentOrganisationYear(today)

const body = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Rehearsal moved" }] }] }

describe.skipIf(!database)("Posts and the News feed over HTTP", () => {
  const t = database as NonNullable<typeof database>
  afterAll(() => t.drop())
  const h = createApiHarness(t)
  let kk: string, mk: string, board: string

  type Caller = Awaited<ReturnType<typeof signedIn>>
  async function signedIn(options?: Parameters<typeof h.createMember>[0]) {
    const { member, cookie } = await h.signedIn(options)
    return { member, cookie, client: h.client(cookie) }
  }
  async function joining(userId: string, groupId: string) {
    await t.db.insert(directMembership).values({ userId, groupId, startDate: "2020-01-01" })
  }
  async function appointing(userId: string, positionCode: PositionCode) {
    await t.db.insert(positionAppointment).values({
      userId,
      contextGroupId: board,
      positionCode,
      organisationYear,
      ...organisationYearPeriod(organisationYear)
    })
  }
  /** Each search word is new, so other tests' Posts never match it. */
  function uniqueWord() {
    return `ord${crypto.randomUUID().replaceAll("-", "")}`
  }

  beforeAll(async () => {
    const [kkGroup, mkGroup, boardGroup] = await t.db
      .insert(group)
      .values([
        { name: "KK", type: GroupType.Choir },
        { name: "MK", type: GroupType.Choir },
        { type: GroupType.Board, organisationYear }
      ])
      .returning()
    if (!kkGroup || !mkGroup || !boardGroup) throw new Error("Missing Group fixtures")
    kk = kkGroup.id
    mk = mkGroup.id
    board = boardGroup.id
    await t.db.insert(choir).values([{ groupId: kk }, { groupId: mk }])
  })

  async function publishTo(author: Caller, targets: { groupId: string | null; voiceFamily: null }[], title: string) {
    const response = await h.request("/api/v1/posts", {
      cookie: author.cookie,
      body: { title, body, publisherGroupId: null, audienceAll: false, targets, publish: true }
    })
    expect(response.status).toBe(201)
    return ((await response.json()) as { id: string }).id
  }

  test("a published Post reaches its audience's feed and nobody else's", async () => {
    const author = await signedIn({ name: "Author Anna" })
    const singer = await signedIn()
    const outsider = await signedIn()
    await joining(author.member.id, kk)
    await joining(singer.member.id, kk)
    await joining(outsider.member.id, mk)
    const word = uniqueWord()
    const id = await publishTo(author, [{ groupId: kk, voiceFamily: null }], word)

    const feed = await listNewsFeedRequest({ client: singer.client, query: { query: word } })
    expect(feed.data).toEqual({
      items: [
        {
          id,
          title: word,
          authorName: "Author Anna",
          showAuthor: true,
          audienceAll: false,
          targets: [{ group: expect.objectContaining({ name: "KK" }), voiceFamily: null }],
          lastEditorName: null,
          lastEditorRecorded: false,
          publishedAt: expect.any(String),
          editedAt: null,
          body,
          unread: true
        }
      ],
      nextCursor: null,
      permissions: { create: true }
    })
    const hidden = await listNewsFeedRequest({ client: outsider.client, query: { query: word } })
    expect(hidden.data?.items).toEqual([])
  })
})
