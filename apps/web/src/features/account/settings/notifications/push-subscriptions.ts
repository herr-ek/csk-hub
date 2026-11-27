import { browserApiClient as client } from "@/core/api-client/browser"
import {
  getPushSubscriptionStatus,
  registerPushSubscription,
  removePushSubscription,
  sendTestPushNotification
} from "@/core/api-client/generated"
import { ApiRequestError, type ApiResult } from "@/core/api-client/result"

/** The data of a successful call; any other answer rejects with an `ApiRequestError`. */
async function unwrap<T>(call: Promise<ApiResult<T>>): Promise<T> {
  const { data, error, response } = await call
  if (response?.ok) return data as T
  throw new ApiRequestError(response?.status ?? 0, error)
}

/**
 * Whether this browser's endpoint is bound to the signed-in User, without revealing another owner.
 * An unsupported endpoint is `unsupported`; a failed lookup rejects rather than reading as unbound.
 */
export async function getPushSubscriptionBinding(endpoint: string) {
  return (await unwrap(getPushSubscriptionStatus({ client, body: { endpoint } }))).binding
}

/** Binds this browser's subscription, as `PushSubscription.toJSON()` gives it, to the signed-in User. */
export async function subscribeUserToPush({ endpoint, expirationTime, keys }: PushSubscriptionJSON) {
  await unwrap(
    registerPushSubscription({
      client,
      body: {
        endpoint: endpoint ?? "",
        expirationTime,
        keys: { p256dh: keys?.p256dh ?? "", auth: keys?.auth ?? "" }
      }
    })
  )
}

/** Removes only the signed-in User's binding for the endpoint and reports whether it existed. */
export async function unsubscribeUserFromPush(endpoint: string) {
  return unwrap(removePushSubscription({ client, body: { endpoint } }))
}

/** Sends a test to the signed-in User's subscriptions and reports how the push providers answered. */
export async function sendPushNotificationTest(message: string) {
  return unwrap(sendTestPushNotification({ client, body: { message } }))
}
