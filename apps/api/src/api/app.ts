import { oauthProviderAuthServerMetadata } from "@better-auth/oauth-provider"
import {
  type ApiHost,
  apiError,
  bindRequest,
  createRouter,
  handleApiError,
  limitBody,
  noStore,
  requireHubOriginForStream,
  requireHubOriginForWrites
} from "@/core/http"
import { createRealtimeRouter } from "@/core/realtime/http"
import { conversationActivityPolicy } from "@/features/messaging/activity"
import { APPLICATION_API_PREFIX, applicationRoutes, REALTIME_ACK_PATH, REALTIME_PREFIX } from "./routes"

/** The API, served for `host`. `getApiContract` (`contract.ts`) documents the same routes. */
export function createApi(host: ApiHost) {
  const { auth, publicOrigin, shutdown } = host
  const bind = bindRequest(host)
  const authorizationServerMetadata = oauthProviderAuthServerMetadata(auth)

  return (
    createRouter()
      // RFC 8414 places this document at the root even though the issuer is mounted at /api/auth.
      .get("/.well-known/oauth-authorization-server/api/auth", (c) => authorizationServerMetadata(c.req.raw))
      .on(["GET", "POST"], "/api/auth/*", (c) => auth.handler(c.req.raw))
      .use(`${APPLICATION_API_PREFIX}/*`, bind, noStore, limitBody, requireHubOriginForWrites(publicOrigin))
      .use(`${REALTIME_PREFIX}/*`, bind, requireHubOriginForStream(publicOrigin))
      .use(REALTIME_ACK_PATH, limitBody)
      .route(REALTIME_PREFIX, createRealtimeRouter(conversationActivityPolicy, shutdown))
      .route(APPLICATION_API_PREFIX, applicationRoutes)
      .notFound((c) => apiError(c, 404, "NOT_FOUND"))
      .onError(handleApiError)
  )
}
