import { type BroadcastResult, sendBroadcast } from "@csk-hub/api-client"
import { mutationOptions } from "@tanstack/react-query"
import { ApiRequestError, errorKind } from "@/core/api-client/result"

type BroadcastOutcome = BroadcastResult | { success: false; error: "messageRequired" | "userRequired" }

/**
 * Sends a test notification to the users named, or to everyone. A refusal the card explains
 * resolves as an unsuccessful outcome; anything else fails the mutation.
 */
export const broadcastMutation = mutationOptions<BroadcastOutcome, Error, { message: string; userIds?: string[] }>({
  mutationFn: async ({ message, userIds }) => {
    const { data, error, response } = await sendBroadcast({ body: { message, userIds } })
    if (data) return data
    const kind = errorKind(error)
    if (kind === "message-required") return { success: false, error: "messageRequired" }
    if (kind === "user-required") return { success: false, error: "userRequired" }
    throw new ApiRequestError(response?.status ?? 0, error)
  }
})
