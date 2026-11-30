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

export type ApiHost = Readonly<{
  auth: Auth
  database: Database
  publicOrigin?: string
  scheduleDelivery?: () => void
  shutdown?: AbortSignal
}>

type ApiServices = Readonly<{
  auth: Auth
  database: Database
  /** Starts outbox delivery after a write commits. */
  scheduleDelivery: () => void
}>

export type ApiDependencies = Readonly<{
  services: ApiServices
  resolveRequest: (headers: Headers, responseHeaders: Headers) => Promise<ResolvedRequest>
}>

export type ApiEnv = {
  Variables: {
    services: ApiServices
    /** Re-reads the session and User. Call once per operation. */
    resolveRequest: () => Promise<ResolvedRequest>
  }
}
