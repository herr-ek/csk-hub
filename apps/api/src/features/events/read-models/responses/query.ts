import { collectsResponses, type RsvpAnswer } from "@csk-hub/shared/features/events/model"
import { eq, sql } from "drizzle-orm"
import { event } from "@/core/db/schema/events"
import type { EventsAccess } from "../../access"
import { listActiveAudience, listResponses } from "../../responses"

export type EventResponsesView = NonNullable<Awaited<ReturnType<typeof getEventResponses>>>

/** For Admins only: null for anyone else, and for an Event that collects no Responses and has none. */
export async function getEventResponses(
  { database, authorize }: EventsAccess,
  { eventId, now = new Date() }: { eventId: string; now?: Date }
) {
  return database.transaction(async (tx) => {
    await tx.execute(sql`SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY`)
    if (!(await authorize(tx)).can({ action: "event.administer" })) return null
    const [row] = await tx
      .select({
        id: event.id,
        participationMode: event.participationMode,
        startsAt: event.startsAt,
        respondBy: event.respondBy
      })
      .from(event)
      .where(eq(event.id, eventId))
    if (!row) return null
    const responses = await listResponses(tx, row.id)
    if (!collectsResponses(row.participationMode) && responses.length === 0) return null

    const audience = await listActiveAudience(tx, row, now)
    const answered = new Set(responses.map(({ userId }) => userId))
    const count = (answer: RsvpAnswer) => responses.filter((response) => response.answer === answer).length
    return {
      counts: { Yes: count("Yes"), No: count("No"), Maybe: count("Maybe") },
      responses: responses.map((response) => ({
        ...response,
        late: row.respondBy !== null && response.respondedAt > row.respondBy
      })),
      notAnswered: audience.filter(({ id }) => !answered.has(id)).sort((a, b) => a.name.localeCompare(b.name, "sv"))
    }
  })
}
