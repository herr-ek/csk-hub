import type { Auth } from "@/core/auth/create-auth"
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
  /**
   * The User of a validated session even when they are no longer active, otherwise null. Only for
   * cleanup a signed-in User may still do, such as removing their own push binding on sign-out.
   */
  sessionUserId: string | null
}>

/** What an OIDC consent screen shows about a signed authorization request. */
export type ConsentRequest = Readonly<{ clientName: string; redirectHost: string; scopes: string[] }>

/** Better Auth's request handlers, mounted unchanged, and the few server calls routes make. */
export type AuthHandlers = Readonly<{
  handler: (request: Request) => Promise<Response>
  authorizationServerMetadata: (request: Request) => Promise<Response>
  /**
   * Sets the first password of the User whose session the headers carry. Throws Better Auth's
   * error when there is no valid session.
   */
  setPassword: (headers: Headers, newPassword: string) => Promise<void>
  /**
   * The client and scopes of a signed OAuth authorization query, as the provider redirected to the
   * consent page with it. Null when the signature does not verify or the client is unknown.
   */
  describeConsentRequest: (oauthQuery: string, headers: Headers) => Promise<ConsentRequest | null>
}>

/**
 * Better Auth operations used by Hub administration routes. Pass the caller’s headers so
 * Better Auth can check the caller’s session and role on protected operations.
 */
type AdministrationEndpoint =
  | "createUser"
  | "signInMagicLink"
  | "banUser"
  | "unbanUser"
  | "removeUser"
  | "setRole"
  | "getOpenIdConfig"
  | "getOAuthClients"
  | "rotateClientSecret"
  | "adminUpdateOAuthClient"
  | "adminCreateOAuthClient"

export type AuthApi = {
  [Name in AdministrationEndpoint]: (...args: Parameters<Auth["api"][Name]>) => ReturnType<Auth["api"][Name]>
}

/**
 * What the API needs from its host. Assembly calls none of these, so tests and the contract
 * export can build the app without a database or listener.
 */
export type ApiDependencies = Readonly<{
  auth: AuthHandlers
  authApi: AuthApi
  /**
   * Resolves fresh authority from request headers. Call it once per protected operation. Cookies
   * the session read sets, such as deleting a revoked session's, are appended to `responseHeaders`
   * for the response to carry.
   */
  resolveRequest: (headers: Headers, responseHeaders: Headers) => Promise<ResolvedRequest>
  /** The application database or a disposable test database. */
  database: Database
  /** The server secret; Member ID derives its own encryption key from it. */
  secret: string
  /**
   * The origin browsers use, e.g. `https://hub.example`. When set, unsafe requests must carry it
   * as `Origin`, so other Hub servers can reach the API by service name. When unset, the Origin
   * must match the request's own host.
   */
  publicOrigin?: string
  /**
   * Starts delivering the outbox records a write queued. Call it after the write's transaction
   * commits; it returns at once. The host decides how delivery runs: in Docker it wakes the
   * process's worker, on Vercel it keeps a bounded run alive past the response.
   */
  scheduleDelivery: () => void
  /** Aborts when the host shuts down, so long-lived responses such as event streams end. */
  shutdown?: AbortSignal
}>

export type ApiEnv = {
  Variables: {
    /**
     * Resolves this request's fresh authority. Each call re-reads the session and User, so call
     * it once per operation and pass the result down; never cache it across requests.
     */
    resolveRequest: () => Promise<ResolvedRequest>
    database: Database
    auth: AuthHandlers
    authApi: AuthApi
    secret: string
    /** See `ApiDependencies.scheduleDelivery`: call it after a write that queued activity commits. */
    scheduleDelivery: () => void
  }
}
