import { locales } from "@csk-hub/shared/core/i18n/locales"
import { logger } from "@csk-hub/shared/core/logging"
import { getErrorCode, getErrorName, getErrorStatus } from "@csk-hub/shared/shared/errors"
import { validationMessageIds } from "@csk-hub/shared/shared/schemas"
import { createRoute, z } from "@hono/zod-openapi"
import type { Context } from "hono"
import { type ApiEnv, createRouter, errorResponses, jsonBody, jsonResponse, ValidationErrorSchema } from "@/core/http"
import { hasActiveSubscription, sendToUser, subscribe, unsubscribe } from "@/core/notifications"
import { InvalidNotificationSubscriptionError } from "@/core/notifications/subscription-validation"
import { updateUserPreferences } from "@/core/preferences"
import { activationSchema } from "./activation-schema"

const ActivationErrorSchema = z
  .object({
    code: z
      .enum([
        "PASSWORD_REQUIRED",
        "PASSWORD_TOO_SHORT",
        "CONFIRM_PASSWORD_REQUIRED",
        "PASSWORDS_MISMATCH",
        "INVALID_LINK"
      ])
      .openapi({ description: "Why activation failed. Tolerate unknown codes." })
  })
  .openapi("ActivationError")

const SubscriptionErrorSchema = z
  .object({
    code: z.enum(["INVALID_SUBSCRIPTION"]).openapi({
      description: "The endpoint or keys are not a supported browser push subscription."
    })
  })
  .openapi("PushSubscriptionError")

const EndpointSchema = z.object({ endpoint: z.string().max(2048) }).openapi("PushEndpoint")

const PushSubscriptionSchema = z
  .object({
    endpoint: z.string().max(2048),
    expirationTime: z.number().nullable().optional(),
    keys: z.object({ p256dh: z.string().max(256), auth: z.string().max(256) })
  })
  .openapi("PushSubscription", { description: "A browser's `PushSubscription.toJSON()`." })

const deliveryCounts = {
  accepted: z.int(),
  failed: z.int(),
  failureCategories: z.record(z.string(), z.int())
}

const DeliveryResultSchema = z
  .discriminatedUnion("success", [
    z.object({ success: z.literal(true), ...deliveryCounts }),
    z.object({
      success: z.literal(false),
      error: z.enum(["noActiveSubscriptions", "noRecipients", "deliveryFailed"]),
      ...deliveryCounts
    })
  ])
  .openapi("PushDeliveryResult")

const routes = {
  updateLocalePreference: createRoute({
    method: "put",
    path: "/account/locale",
    operationId: "updateLocalePreference",
    summary: "Saves the caller's locale preference, keeping their other preferences.",
    tags: ["account"],
    request: jsonBody(z.object({ locale: z.enum(locales) }).openapi("LocalePreference")),
    responses: { 204: { description: "Saved." }, 400: errorResponses[400], 401: errorResponses[401] }
  }),
  getPushSubscriptionStatus: createRoute({
    method: "post",
    path: "/account/push-subscriptions/status",
    operationId: "getPushSubscriptionStatus",
    summary: "Whether this browser's push endpoint is bound to the caller.",
    description:
      "A read sent as POST so the endpoint, a bearer-like secret, stays out of URLs and logs. Another User's " +
      "binding reads as `unbound`; an unsupported endpoint reads as `unsupported`, so the browser can drop it.",
    tags: ["account"],
    request: jsonBody(EndpointSchema),
    responses: {
      200: jsonResponse(
        "The binding.",
        z.object({ binding: z.enum(["bound", "unbound", "unsupported"]) }).openapi("PushSubscriptionStatus")
      ),
      400: errorResponses[400],
      401: errorResponses[401]
    }
  }),
  registerPushSubscription: createRoute({
    method: "post",
    path: "/account/push-subscriptions",
    operationId: "registerPushSubscription",
    summary: "Binds a browser push subscription to the caller, taking it over from any earlier owner.",
    tags: ["account"],
    request: jsonBody(PushSubscriptionSchema),
    responses: {
      204: { description: "Bound." },
      400: jsonResponse(
        "Not a supported push subscription, or the request failed validation.",
        z.union([ValidationErrorSchema, SubscriptionErrorSchema])
      ),
      401: errorResponses[401]
    }
  }),
  sendTestPushNotification: createRoute({
    method: "post",
    path: "/account/push-subscriptions/test",
    operationId: "sendTestPushNotification",
    summary: "Sends a test notification to the caller's own active subscriptions.",
    tags: ["account"],
    request: jsonBody(z.object({ message: z.string().trim().min(1).max(500) }).openapi("PushTestMessage")),
    responses: {
      200: jsonResponse("How the push providers answered.", DeliveryResultSchema),
      400: errorResponses[400],
      401: errorResponses[401]
    }
  }),
  removePushSubscription: createRoute({
    method: "post",
    path: "/account/push-subscriptions/remove",
    operationId: "removePushSubscription",
    summary:
      "Removes the caller's own binding for a push endpoint, as on disabling notifications or signing out. " +
      "A signed-in User who has become inactive may still remove theirs.",
    description: "Sent as POST so the endpoint, a bearer-like secret, stays out of URLs and logs.",
    tags: ["account"],
    request: jsonBody(EndpointSchema),
    responses: {
      200: jsonResponse(
        "Whether a binding of the caller's was removed.",
        z.object({ removed: z.boolean() }).openapi("PushSubscriptionRemoval")
      ),
      400: jsonResponse(
        "Not a supported push endpoint, or the request failed validation.",
        z.union([ValidationErrorSchema, SubscriptionErrorSchema])
      ),
      401: errorResponses[401]
    }
  }),
  activateAccount: createRoute({
    method: "post",
    path: "/account/activation",
    operationId: "activateAccount",
    summary: "Sets an invited User's first password from the session their magic link opened.",
    tags: ["account"],
    request: jsonBody(z.object({ password: z.string(), confirmPassword: z.string() }).openapi("Activation")),
    responses: {
      204: { description: "Activated." },
      400: jsonResponse(
        "The passwords break the password policy, or the request failed validation.",
        z.union([ValidationErrorSchema, ActivationErrorSchema])
      ),
      401: jsonResponse("`INVALID_LINK`: no valid magic-link session.", ActivationErrorSchema)
    }
  })
}

function activationFailure(issues: z.core.$ZodIssue[]) {
  if (issues.some((issue) => issue.message === validationMessageIds.passwordsMismatch)) return "PASSWORDS_MISMATCH"
  const issue = issues[0]
  if (issue?.message === validationMessageIds.required) {
    return issue.path[0] === "confirmPassword" ? "CONFIRM_PASSWORD_REQUIRED" : "PASSWORD_REQUIRED"
  }
  return "PASSWORD_TOO_SHORT"
}

/** The caller's User ID, only while they are signed in and active. */
async function activeUserId(c: Context<ApiEnv>) {
  const { authorization } = await c.var.resolveRequest()
  return authorization.requirePermission({ action: "app.access" }).userId
}

function invalidSubscription(c: Context) {
  return c.json({ code: "INVALID_SUBSCRIPTION" as const }, 400)
}

/** The caller's own account: locale, push subscriptions and activation. Mounted under `/api/v1`. */
export const accountRouter = createRouter()

accountRouter.openapi(routes.updateLocalePreference, async (c) => {
  const userId = await activeUserId(c)
  await updateUserPreferences(c.var.services.database, userId, { locale: c.req.valid("json").locale })
  return c.body(null, 204)
})

accountRouter.openapi(routes.getPushSubscriptionStatus, async (c) => {
  const userId = await activeUserId(c)
  try {
    const bound = await hasActiveSubscription(c.var.services.database, userId, c.req.valid("json").endpoint)
    return c.json({ binding: bound ? ("bound" as const) : ("unbound" as const) }, 200)
  } catch (error) {
    if (error instanceof InvalidNotificationSubscriptionError) return c.json({ binding: "unsupported" as const }, 200)
    throw error
  }
})

accountRouter.openapi(routes.registerPushSubscription, async (c) => {
  const userId = await activeUserId(c)
  try {
    await subscribe(c.var.services.database, userId, c.req.valid("json"))
  } catch (error) {
    if (error instanceof InvalidNotificationSubscriptionError) return invalidSubscription(c)
    throw error
  }
  return c.body(null, 204)
})

accountRouter.openapi(routes.sendTestPushNotification, async (c) => {
  const userId = await activeUserId(c)
  return c.json(await sendToUser(c.var.services.database, userId, { body: c.req.valid("json").message }), 200)
})

accountRouter.openapi(routes.removePushSubscription, async (c) => {
  // Signing out removes the binding first, so an inactive User may still remove their own.
  const { sessionUserId } = await c.var.resolveRequest()
  if (!sessionUserId) return c.json({ code: "UNAUTHENTICATED" as const }, 401)
  try {
    const removed = await unsubscribe(c.var.services.database, sessionUserId, c.req.valid("json").endpoint)
    return c.json({ removed }, 200)
  } catch (error) {
    if (error instanceof InvalidNotificationSubscriptionError) return invalidSubscription(c)
    throw error
  }
})

accountRouter.openapi(routes.activateAccount, async (c) => {
  const input = activationSchema.safeParse(c.req.valid("json"))
  if (!input.success) return c.json({ code: activationFailure(input.error.issues) }, 400)
  try {
    await c.var.services.auth.api.setPassword({
      headers: c.req.raw.headers,
      body: { newPassword: input.data.password }
    })
  } catch (error) {
    const status = getErrorStatus(error)
    const code = getErrorCode(error)
    if (status === 401 || code === "INVALID_TOKEN" || code === "SESSION_EXPIRED") {
      return c.json({ code: "INVALID_LINK" as const }, 401)
    }
    logger.error("auth.activation.failed", { errorCode: code, errorName: getErrorName(error), status })
    throw error
  }
  return c.body(null, 204)
})
