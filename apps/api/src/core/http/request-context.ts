import type { RequestAuthorization } from "@/core/authz/authorization"
import type { Database } from "@/core/db"

/** Trusted facts for one protected operation, resolved from the request's own credentials. */
export type ResolvedRequest = Readonly<{
  /** A fresh actor snapshot: the session is revalidated and the User's status and roles reloaded. */
  authorization: RequestAuthorization
  /** The impersonating Admin's User ID when the session is an impersonation, otherwise null. */
  impersonatedBy: string | null
  /** The validated login session's ID when there is an actor, otherwise null. */
  sessionId: string | null
}>

/** Better Auth's request handlers, mounted unchanged. */
export type AuthHandlers = Readonly<{
  handler: (request: Request) => Promise<Response>
  authorizationServerMetadata: (request: Request) => Promise<Response>
}>

/**
 * What the API needs from its host. Assembly calls none of these, so tests and the contract
 * export can build the app without a database or listener.
 */
export type ApiDependencies = Readonly<{
  auth: AuthHandlers
  /** Resolves fresh authority from request headers. Call it once per protected operation. */
  resolveRequest: (headers: Headers) => Promise<ResolvedRequest>
  /** The application database or a disposable test database. */
  database: Database
  /**
   * The origin browsers use, e.g. `https://hub.example`. When set, unsafe requests must carry it
   * as `Origin`, so other Hub servers can reach the API by service name. When unset, the Origin
   * must match the request's own host.
   */
  publicOrigin?: string
}>

export type ApiEnv = {
  Variables: {
    /**
     * Resolves this request's fresh authority. Each call re-reads the session and User, so call
     * it once per operation and pass the result down; never cache it across requests.
     */
    resolveRequest: () => Promise<ResolvedRequest>
    database: Database
  }
}
