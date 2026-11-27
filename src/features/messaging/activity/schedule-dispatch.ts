import "server-only"

import { scheduleActivityDispatch as scheduleDispatch } from "@/core/realtime/schedule-dispatch"
import { conversationActivityPolicy } from "./delivery-policy"

/** Call after commit. */
export function scheduleActivityDispatch() {
  scheduleDispatch(conversationActivityPolicy)
}
