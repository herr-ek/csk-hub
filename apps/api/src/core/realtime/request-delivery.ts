import { getEnv } from "@/core/config/env"
import type { Database } from "@/core/db"
import { deliverPendingActivity } from "./deliver-pending"
import type { ActivityDeliveryPolicy } from "./delivery-access"
import { DispatchWakeup } from "./dispatch-wakeup"

/** How long one delivery run may last after the write that started it. */
const DELIVERY_WINDOW_MS = 30_000

/**
 * `scheduleDelivery` for a host without a long-running process (Vercel): each call starts, or
 * wakes, one bounded delivery run in this instance and hands it to `keepAlive` (`waitUntil()`), so
 * the host keeps the instance running until the run ends. Concurrent writes share the run; a run
 * whose window expired finishes its wave before a new window starts. Work left over waits for
 * the next write: nothing delivers while the deployment is idle.
 */
export function createRequestDelivery(
  database: Database,
  policy: ActivityDeliveryPolicy,
  keepAlive: (work: Promise<void>) => void
) {
  let active: { wakeup: DispatchWakeup; signal: AbortSignal; promise: Promise<void> } | undefined

  function run(): Promise<void> {
    if (active) {
      if (active.signal.aborted) return active.promise.then(run)
      active.wakeup.wake()
      return active.promise
    }
    const wakeup = new DispatchWakeup()
    const signal = AbortSignal.timeout(DELIVERY_WINDOW_MS)
    const promise = deliverPendingActivity(database, policy, signal, wakeup).finally(() => {
      active = undefined
    })
    active = { wakeup, signal, promise }
    return promise
  }

  return () => {
    if (getEnv().REDIS_URL) keepAlive(run())
  }
}
