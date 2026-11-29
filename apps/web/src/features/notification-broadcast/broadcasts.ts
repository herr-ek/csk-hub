import { browserApiClient as client } from "@/core/api-client/browser"
import { type BroadcastResult, sendBroadcast } from "@/core/api-client/generated"
import { ApiRequestError, errorKind } from "@/core/api-client/result"

type BroadcastOutcome = BroadcastResult | { success: false; error: "messageRequired" | "userRequired" }

async function broadcast(message: string, userIds?: string[]): Promise<BroadcastOutcome> {
  const { data, error, response } = await sendBroadcast({ client, body: { message, userIds } })
  if (data) return data
  const kind = errorKind(error)
  if (kind === "message-required") return { success: false, error: "messageRequired" }
  if (kind === "user-required") return { success: false, error: "userRequired" }
  throw new ApiRequestError(response?.status ?? 0, error)
}

export function sendTestNotificationToAll(message: string) {
  return broadcast(message)
}

export function sendTestNotificationToUsers(userIds: string[], message: string) {
  return broadcast(message, userIds)
}
