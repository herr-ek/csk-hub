import { createConfiguredAuth } from "@/core/auth"
import type { Env } from "@/core/config/env"
import { createDb, type Db } from "@/core/db"
import { type ApiHost, createRequestResolver } from "@/core/http"
import type { ActivityDeliveryPolicy } from "@/core/realtime/delivery-access"
import { conversationActivityPolicy } from "@/features/messaging/activity"

/** How a process delivers the outbox. `wake` starts delivery after a write commits. */
type Delivery = { wake: () => void }

type HostOptions<D extends Delivery> = {
  /** The origin writes must come from; `undefined` accepts the host each request was sent to. */
  publicOrigin: string | undefined
  /** Starts this process's outbox delivery for the database and the activity policy. */
  startDelivery: (database: Db, policy: ActivityDeliveryPolicy) => D
  /** Ends open event streams when the process stops. */
  shutdown?: AbortSignal
}

/**
 * Builds the services an entry point serves the API with, once, from the application's
 * environment: the database, Better Auth, session resolution and delivery of Conversation
 * activity. Returns the database and the delivery beside the host, so a process can stop them.
 */
export function createHost<D extends Delivery>(env: Env, { publicOrigin, startDelivery, shutdown }: HostOptions<D>) {
  const database = createDb(env.POSTGRES_URL)
  const auth = createConfiguredAuth(database)
  const delivery = startDelivery(database, conversationActivityPolicy)
  const host: ApiHost = {
    auth,
    database,
    publicOrigin,
    scheduleDelivery: delivery.wake,
    shutdown,
    resolveRequest: createRequestResolver(auth, database)
  }
  return { host, database, delivery }
}
