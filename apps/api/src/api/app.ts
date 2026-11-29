import { bodyLimit } from "hono/body-limit"
import { createMiddleware } from "hono/factory"
import { type ApiDependencies, type ApiEnv, apiError, createRouter, handleApiError } from "@/core/http"
import { createRealtimeRouter } from "@/core/realtime/http"
import { accountRouter } from "@/features/account/http"
import { eventsRouter } from "@/features/events/http"
import { memberIdRouter } from "@/features/member-id"
import { membersRouter } from "@/features/members/http"
import { conversationActivityPolicy } from "@/features/messaging/activity"
import { messagingRouter } from "@/features/messaging/http"
import { broadcastsRouter } from "@/features/notification-broadcast/http"
import { oauthConsentRouter, oidcClientAdministrationRouter } from "@/features/oidc-clients/http"
import { orgStructureRouter } from "@/features/org-structure/http"
import { postsRouter } from "@/features/posts/http"
import { usersRouter } from "@/features/user-management/http"
import { currentActorRouter } from "./current-actor"

const openApiInfo = {
  title: "CSK Hub API",
  version: "1.0.0",
  description: "Authentication endpoints under /api/auth belong to Better Auth and are used through its client."
}

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"])

/** Next's default limit on a Server Action's body, which these requests replaced. */
export const MAX_REQUEST_BODY_BYTES = 1024 * 1024

const limitBody = bodyLimit({
  maxSize: MAX_REQUEST_BODY_BYTES,
  onError: (c) => apiError(c, 413, "PAYLOAD_TOO_LARGE")
})

function isHubOrigin(origin: string | undefined, url: string, publicOrigin: string | undefined) {
  if (!origin) return false
  try {
    if (publicOrigin) return new URL(origin).origin === new URL(publicOrigin).origin
    return new URL(origin).host === new URL(url).host
  } catch {
    return false
  }
}

/**
 * Assembles the HTTP API from feature routers. It opens no listener and touches no dependency
 * until a request arrives, so tests and the contract export can call it freely.
 *
 * Add a feature by exporting a `createRouter()` router from its public entrypoint and mounting it
 * below under `/api/v1`.
 */
export function createApi(dependencies: ApiDependencies) {
  const api = createRouter()

  // Better Auth serves OpenID discovery inside its mount; RFC 8414 puts this one at the root.
  api.get("/.well-known/oauth-authorization-server/api/auth", (c) =>
    dependencies.auth.authorizationServerMetadata(c.req.raw)
  )
  api.on(["GET", "POST"], "/api/auth/*", (c) => dependencies.auth.handler(c.req.raw))

  // Responses carry the cookies a session read sets, so a revoked or
  // expired session's cookies are deleted.
  const bindRequest = createMiddleware<ApiEnv>(async (c, next) => {
    const sessionCookies = new Headers()
    c.set("resolveRequest", () => dependencies.resolveRequest(c.req.raw.headers, sessionCookies))
    c.set("database", dependencies.database)
    c.set("auth", dependencies.auth)
    c.set("authApi", dependencies.authApi)
    c.set("secret", dependencies.secret)
    c.set("scheduleDelivery", dependencies.scheduleDelivery)
    await next()
    for (const cookie of sessionCookies.getSetCookie()) c.header("Set-Cookie", cookie, { append: true })
  })

  api.use("/api/v1/*", bindRequest, async (c, next) => {
    await next()
    // Every operation is personalised by the caller's session; nothing may be shared-cached.
    c.header("Cache-Control", "private, no-store")
  })

  api.use("/api/v1/*", limitBody, async (c, next) => {
    // Session cookies authenticate these requests, so state changes must come from Hub itself:
    // browsers send Origin on unsafe requests, and Hub's own servers and apps set it.
    if (!SAFE_METHODS.has(c.req.method) && !isHubOrigin(c.req.header("origin"), c.req.url, dependencies.publicOrigin)) {
      return apiError(c, 403, "FORBIDDEN")
    }
    await next()
  })

  // Frozen paths that predate /api/v1; the installed iPhone app uses them unchanged.
  api.use("/api/member-id/*", bindRequest)
  api.route("/api/member-id", memberIdRouter)

  // Paths fixed by the browser's EventSource; Messaging decides who may receive what.
  api.use("/api/realtime/*", bindRequest, async (c, next) => {
    // The same Origin rule, and a cross-origin page may not open the User's event stream either.
    const origin = c.req.header("origin")
    const required = !SAFE_METHODS.has(c.req.method) || origin !== undefined
    if (required && !isHubOrigin(origin, c.req.url, dependencies.publicOrigin)) return c.body(null, 403)
    await next()
  })
  api.use("/api/realtime/ack", limitBody)
  api.route("/api/realtime", createRealtimeRouter(conversationActivityPolicy, dependencies.shutdown))

  const v1 = createRouter()
    .route("/", currentActorRouter)
    .route("/", accountRouter)
    .route("/", oauthConsentRouter)
    .route("/", oidcClientAdministrationRouter)
    .route("/", membersRouter)
    .route("/", messagingRouter)
    .route("/", postsRouter)
    .route("/", eventsRouter)
    .route("/", orgStructureRouter)
    .route("/", usersRouter)
    .route("/", broadcastsRouter)
  api.route("/api/v1", v1)

  api.notFound((c) => apiError(c, 404, "NOT_FOUND"))
  api.onError(handleApiError)

  return api
}

export type Api = ReturnType<typeof createApi>

/** The OpenAPI 3.0.3 contract generated from the routes' schemas. */
export function getApiContract(api: Api) {
  return api.getOpenAPIDocument({ openapi: "3.0.3", info: openApiInfo })
}
