import { and, eq, ilike, inArray, isNull, or } from "drizzle-orm"
import { env } from "@/core/config/env"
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
  message: string,
  userIds?: string[]
): Promise<BroadcastResult> {
  const ids = userIds ? [...new Set(userIds)] : undefined
  if (ids && !ids.length) return { success: false, error: "noRecipients" }
  let queued = 0
  if (env.REDIS_URL) {
    queued = await database.transaction(async (tx) => {
      const recipients = await tx
        .select({ id: user.id })
        .from(user)
        .where(and(or(eq(user.banned, false), isNull(user.banned)), ids ? inArray(user.id, ids) : undefined))
      const inserted = await queueActivity(
        tx,
        recipients.map(({ id }) => id),
        { kind: "notification.created", toast: { title: { key: "notification" }, description: message } },
        { body: message, href: "/", push: false }
      )
      return inserted ? recipients.length : 0
    })
    if (queued) scheduleDelivery()
  }
  const notification = { body: message }
  const result = await (ids ? sendToUsers(ids, notification, database) : sendToAll(notification, database))
  if (result.success) return { ...result, delivery: "sent" }
  if (queued && result.error === "noActiveSubscriptions") return { success: true, delivery: "queued", queued }
  return { success: false, error: result.error }
}

/** Returns at most 25. */
export async function searchNotificationRecipients(database: Database, search: string) {
  if (!env.REDIS_URL) return { users: await listUsersWithActiveSubscriptions(search, database), requiresPush: true }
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
