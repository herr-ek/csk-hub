import { oauthProviderAuthServerMetadata } from "@better-auth/oauth-provider"
import { bodyLimit } from "hono/body-limit"
import { createMiddleware } from "hono/factory"
import {
  type ApiEnv,
  type ApiHost,
  type ApiServices,
  apiError,
  createRequestResolver,
  createRouter,
  handleApiError
} from "@/core/http"
import { createRealtimeRouter } from "@/core/realtime/http"
import { accountRouter } from "@/features/account/http"
import { eventsRouter } from "@/features/events/http"
import { membersRouter } from "@/features/members/http"
import { conversationActivityPolicy } from "@/features/messaging/activity"
import { messagingRouter } from "@/features/messaging/http"
import { broadcastsRouter } from "@/features/notification-broadcast/http"
import { oauthConsentRouter, oidcClientAdministrationRouter } from "@/features/oidc-clients/http"
import { orgStructureRouter } from "@/features/org-structure/http"
import { postsRouter } from "@/features/posts/http"
import { currentActorRouter } from "@/features/session/http"
import { usersRouter } from "@/features/user-management/http"

const openApiInfo = {
  title: "CSK Hub API",
  version: "1.0.0",
  description: "Authentication endpoints under /api/auth belong to Better Auth and are used through its client."
}

const APPLICATION_API_PREFIX = "/api/v1"
const REALTIME_ACK_PATH = "/api/realtime/ack"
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

/** The API, served for `host`. Without one it has only its routes, as contract generation needs. */
export function createApi(host?: ApiHost) {
  const api = createRouter()

  if (host) {
    const { auth } = host
    const authorizationServerMetadata = oauthProviderAuthServerMetadata(auth)
    // RFC 8414 places this document at the root even though the issuer is mounted at /api/auth.
    api.get("/.well-known/oauth-authorization-server/api/auth", (c) => authorizationServerMetadata(c.req.raw))
    api.on(["GET", "POST"], "/api/auth/*", (c) => auth.handler(c.req.raw))
  }

  const bound = host && {
    services: {
      auth: host.auth,
      database: host.database,
      scheduleDelivery: host.scheduleDelivery ?? (() => {})
    } satisfies ApiServices,
    resolveRequest: host.resolveRequest ?? createRequestResolver(host.auth, host.database)
  }

  const bindRequest = createMiddleware<ApiEnv>(async (c, next) => {
    if (!bound) return next()
    const { services, resolveRequest } = bound
    const sessionCookies = new Headers()
    c.set("services", services)
    c.set("resolveRequest", () => resolveRequest(c.req.raw.headers, sessionCookies))
    await next()
    // A revoked or expired session is cleared by the cookies Better Auth sets during validation.
    for (const cookie of sessionCookies.getSetCookie()) c.header("Set-Cookie", cookie, { append: true })
  })

  api.use(`${APPLICATION_API_PREFIX}/*`, bindRequest, async (c, next) => {
    await next()
    // Every operation is personalised by the caller's session; nothing may be shared-cached.
    c.header("Cache-Control", "private, no-store")
  })

  api.use(`${APPLICATION_API_PREFIX}/*`, limitBody, async (c, next) => {
    // Session cookies authenticate these requests, so state changes must come from Hub itself:
    // browsers send Origin on unsafe requests, and Hub's own servers set it.
    if (!SAFE_METHODS.has(c.req.method) && !isHubOrigin(c.req.header("origin"), c.req.url, host?.publicOrigin)) {
      return apiError(c, 403, "FORBIDDEN")
    }
    await next()
  })

  // Paths fixed by the browser's EventSource; Messaging decides who may receive what.
  api.use("/api/realtime/*", bindRequest, async (c, next) => {
    // The same Origin rule, and a cross-origin page may not open the User's event stream either.
    const origin = c.req.header("origin")
    const required = !SAFE_METHODS.has(c.req.method) || origin !== undefined
    if (required && !isHubOrigin(origin, c.req.url, host?.publicOrigin)) return c.body(null, 403)
    await next()
  })
  api.use(REALTIME_ACK_PATH, limitBody)
  api.route("/api/realtime", createRealtimeRouter(conversationActivityPolicy, host?.shutdown))

  const applicationRoutes = createRouter()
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
  api.route(APPLICATION_API_PREFIX, applicationRoutes)

  api.notFound((c) => apiError(c, 404, "NOT_FOUND"))
  api.onError(handleApiError)

  return api
}

export type Api = ReturnType<typeof createApi>

export function getApiContract(api: Api) {
  const document = api.getOpenAPIDocument({ openapi: "3.0.3", info: openApiInfo })
  for (const [path, operations] of Object.entries(document.paths)) {
    const isApplicationPath = path.startsWith(`${APPLICATION_API_PREFIX}/`)
    if (!isApplicationPath && path !== REALTIME_ACK_PATH) continue
    for (const operation of [operations.post, operations.put, operations.patch, operations.delete]) {
      if (!operation) continue
      if (isApplicationPath) {
        operation.responses[403] ??= {
          description: "The request's Origin is missing or does not match the Hub. Returns `FORBIDDEN`.",
          content: { "application/json": { schema: { $ref: "#/components/schemas/ApiError" } } }
        }
      }
      operation.responses[413] ??= {
        description:
          "The request body exceeds 1 MiB. The API returns a JSON `PAYLOAD_TOO_LARGE` error. " +
          "The standalone Bun server returns an empty 413 above its 2 MiB transport limit.",
        content: { "application/json": { schema: { $ref: "#/components/schemas/ApiError" } } }
      }
    }
  }
  return document
}
