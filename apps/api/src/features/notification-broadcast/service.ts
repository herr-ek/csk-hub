import { ROUTES } from "@csk-hub/shared/core/navigation/site"
import { and, eq, ilike, inArray, isNull, or } from "drizzle-orm"
import { getEnv } from "@/core/config/env"
import type { Database } from "@/core/db"
import { user } from "@/core/db/schema/auth"
import { listUsersWithActiveSubscriptions, sendToAll, sendToUsers } from "@/core/notifications"
import { queueActivity } from "@/core/realtime/outbox"
import type { BroadcastResult } from "./types"

type BroadcastContext = { database: Database; scheduleDelivery: () => void }

/**
 * Authorized callers select recipients. Broadcast push stays bulk and immediate; in-app feedback
 * is queued separately (`push: false` outbox rows) and delivered through `scheduleDelivery`.
 */
export async function notifyUsers(
  { database, scheduleDelivery }: BroadcastContext,
  { message, userIds }: { message: string; userIds?: string[] }
): Promise<BroadcastResult> {
  const ids = userIds ? [...new Set(userIds)] : undefined
  if (ids && !ids.length) return { success: false, error: "noRecipients" }
  let queued = 0
  if (getEnv().REDIS_URL) {
    const recipients = await database
      .select({ id: user.id })
      .from(user)
      .where(and(or(eq(user.banned, false), isNull(user.banned)), ids ? inArray(user.id, ids) : undefined))
    const inserted = await queueActivity(
      database,
      recipients.map(({ id }) => id),
      { kind: "notification.created", toast: { title: { key: "notification" }, description: message } },
      { body: message, href: ROUTES.home, push: false }
    )
    queued = inserted ? recipients.length : 0
    if (queued) scheduleDelivery()
  }
  const notification = { body: message }
  const result = await (ids ? sendToUsers(database, ids, notification) : sendToAll(database, notification))
  if (result.success) return { ...result, delivery: "sent" }
  if (queued && result.error === "noActiveSubscriptions") return { success: true, delivery: "queued", queued }
  return { success: false, error: result.error }
}

/** Returns at most 25. */
export async function searchNotificationRecipients(database: Database, search: string) {
  if (!getEnv().REDIS_URL)
    return { users: await listUsersWithActiveSubscriptions(database, search), requiresPush: true }
  const normalized = search.trim()
  const pattern = `%${normalized.replaceAll("\\", "\\\\").replaceAll("%", "\\%").replaceAll("_", "\\_")}%`
  const users = await database
    .select({ id: user.id, name: user.name, email: user.email })
    .from(user)
    .where(
      and(
        or(eq(user.banned, false), isNull(user.banned)),
        normalized ? or(ilike(user.name, pattern), ilike(user.email, pattern)) : undefined
      )
    )
    .orderBy(user.name)
    .limit(25)
  return { users, requiresPush: false }
}
