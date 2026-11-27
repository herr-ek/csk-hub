import { locales } from "@csk-hub/shared/core/i18n/locales"
import { logger } from "@csk-hub/shared/core/logging"
import { activationSchema } from "@csk-hub/shared/features/account/activation/schemas"
import { getErrorCode, getErrorName, getErrorStatus } from "@csk-hub/shared/shared/errors"
import { validationMessageIds } from "@csk-hub/shared/shared/schemas"
import { createRoute, z } from "@hono/zod-openapi"
import { createRouter, errorResponses, jsonBody, jsonResponse } from "@/core/http"
import { unsubscribe } from "@/core/notifications/subscription"
import { InvalidNotificationSubscriptionError } from "@/core/notifications/subscription-validation"
import { updateUserPreferences } from "@/core/preferences"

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
      description: "The endpoint is not a supported browser push endpoint."
    })
  })
  .openapi("PushSubscriptionError")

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
  removePushSubscription: createRoute({
    method: "post",
    path: "/account/push-subscriptions/remove",
    operationId: "removePushSubscription",
    summary:
      "Removes the caller's own binding for a push endpoint, as on signing out. A signed-in User who has " +
      "become inactive may still remove theirs.",
    description: "Sent as POST so the endpoint, a bearer-like secret, stays out of URLs and logs.",
    tags: ["account"],
    request: jsonBody(z.object({ endpoint: z.string().max(2048) }).openapi("PushEndpoint")),
    responses: {
      200: jsonResponse(
        "Whether a binding of the caller's was removed.",
        z.object({ removed: z.boolean() }).openapi("PushSubscriptionRemoval")
      ),
      400: jsonResponse("Not a supported push endpoint, or the request failed validation.", SubscriptionErrorSchema),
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
      400: jsonResponse("The passwords break the password policy.", ActivationErrorSchema),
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

/** The caller's own account: locale, sign-out push cleanup and activation. Mounted under `/api/v1`. */
export const accountRouter = createRouter()

accountRouter.openapi(routes.updateLocalePreference, async (c) => {
  const { authorization } = await c.var.resolveRequest()
  const { userId } = authorization.requirePermission({ action: "app.access" })
  await updateUserPreferences(userId, { locale: c.req.valid("json").locale }, c.var.database)
  return c.body(null, 204)
})

accountRouter.openapi(routes.removePushSubscription, async (c) => {
  // Signing out removes the binding first, so an inactive User may still remove their own.
  const { sessionUserId } = await c.var.resolveRequest()
  if (!sessionUserId) return c.json({ code: "UNAUTHENTICATED" as const }, 401)
  try {
    const removed = await unsubscribe(sessionUserId, c.req.valid("json").endpoint, c.var.database)
    return c.json({ removed }, 200)
  } catch (error) {
    if (error instanceof InvalidNotificationSubscriptionError)
      return c.json({ code: "INVALID_SUBSCRIPTION" as const }, 400)
    throw error
  }
})

accountRouter.openapi(routes.activateAccount, async (c) => {
  const input = activationSchema.safeParse(c.req.valid("json"))
  if (!input.success) return c.json({ code: activationFailure(input.error.issues) }, 400)
  try {
    await c.var.auth.setPassword(c.req.raw.headers, input.data.password)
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
