import { useSession } from "@/core/auth/session"
import { ActivityConnection, type AffectedReads } from "./ActivityConnection"

/**
 * Opens the signed-in User's shared real-time connection for live updates and notifications.
 * Impersonated sessions get no connection, as the stream refuses them. A new session opens a new
 * connection.
 */
export function ActivitySubscription({ affectedReads }: { affectedReads: AffectedReads }) {
  const session = useSession()
  if (!session || session.session.impersonatedBy) return null
  return <ActivityConnection key={session.session.id} userId={session.user.id} affectedReads={affectedReads} />
}
