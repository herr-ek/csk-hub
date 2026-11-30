import { hasAdminRole } from "@csk-hub/shared/shared/roles"
import { eq, sql } from "drizzle-orm"
import type { Database, Transaction } from "@/core/db"
import { user } from "@/core/db/schema/auth"
import type { AuthorizationActor, AuthorizationSession, PermissionRequest } from "./model"
import { evaluatePermission } from "./policy-registry"

export const AUTHORIZATION_DENIED = "AUTHORIZATION_DENIED"

/** Server diagnostics only. Transports must not disclose resource existence or actor details. */
export class AuthorizationDeniedError extends Error {
  readonly code = AUTHORIZATION_DENIED

  constructor(
    readonly request: PermissionRequest,
    readonly actor: AuthorizationActor | null
  ) {
    super("The current actor is not authorized to perform this operation.")
    this.name = "AuthorizationDeniedError"
  }
}

type Dependencies = {
  database: Database
  readSession: () => Promise<AuthorizationSession | null>
}

export type RequestAuthorization = Readonly<{
  /** Identity snapshot for loading actor-specific facts, never a durable permission grant. */
  actor: AuthorizationActor | null
  /** Evaluates trusted resource facts using this operation's actor snapshot; no I/O or locks. */
  can: (request: PermissionRequest) => boolean
  /** Returns the actor for attribution or throws AuthorizationDeniedError using the same policy. */
  requirePermission: (request: PermissionRequest) => AuthorizationActor
}>

/**
 * Composes trusted session/actor resolution with the pure policies. The resolver must validate
 * the actual request session, bypassing cookie caches. Session role/status claims are ignored.
 * Resource and relationship attributes come from the calling feature's trusted server reads.
 */
export function createAuthorization({ database, readSession }: Dependencies) {
  return bindAuthorization(database, async () => (await readSession())?.user.id)
}

/** Reloads User facts for an identity whose session the caller has already validated. */
export function authorizationForValidatedUser(database: Database, userId: string) {
  return bindAuthorization(database, async () => userId)
}

function bindAuthorization(database: Database, readUserId: () => Promise<string | undefined>) {
  async function getActor(connection: Database, userId: string | undefined): Promise<AuthorizationActor | null> {
    if (userId === undefined) return null
    const [row] = await connection
      .select({ id: user.id, role: user.role, banned: user.banned })
      .from(user)
      .where(eq(user.id, userId))
    if (!row || row.banned === true) return null
    return Object.freeze({
      userId: row.id,
      isAdmin: hasAdminRole(row.role)
    })
  }

  /**
   * Resolves one fresh actor snapshot for one server operation. Load facts in the same operation,
   * then call can/requirePermission; never cache or reuse this object across requests or writes.
   * A supplied transaction shares visibility but acquires no authorization/revocation locks.
   * The feature must coordinate resource/fact reads and writes with their concurrent writers.
   */
  async function forCurrentRequest(connection = database): Promise<RequestAuthorization> {
    return snapshot(await getActor(connection, await readUserId()))
  }

  function snapshot(actor: AuthorizationActor | null): RequestAuthorization {
    function can(request: PermissionRequest): boolean {
      return evaluatePermission(actor, request)
    }

    function requirePermission(request: PermissionRequest): AuthorizationActor {
      if (!actor || !can(request)) throw new AuthorizationDeniedError(request, actor)
      return actor
    }

    return Object.freeze({ actor, can, requirePermission })
  }

  /**
   * Validate the session before leasing a transaction connection, then resolve current User
   * facts inside the transaction. Reuse its snapshot for every resource check. Call on a
   * database client: session validation may itself need a connection from the same pool.
   *
   * Pass `readOnly` for work that only reads. All its statements then see one committed state,
   * so rows need no locks to agree with each other, and any write fails.
   */
  async function withCurrentRequest<T>(
    work: (access: RequestAuthorization, tx: Transaction) => Promise<T>,
    connection = database,
    { readOnly = false }: { readOnly?: boolean } = {}
  ): Promise<T> {
    const userId = await readUserId()
    return connection.transaction(async (tx) => {
      // A statement rather than transaction options: Postgres refuses it inside a transaction
      // already under way, where the options would be silently ignored.
      if (readOnly) await tx.execute(sql`SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY`)
      return work(snapshot(await getActor(tx, userId)), tx)
    })
  }

  /** Resolves a fresh actor for this check. Expected denials are false; session/DB failures propagate. */
  async function can(request: PermissionRequest, connection = database): Promise<boolean> {
    return (await forCurrentRequest(connection)).can(request)
  }

  /**
   * Resolves a fresh actor and applies the same policy as can. Returns attribution or throws
   * AuthorizationDeniedError. Supplied attributes must describe the resource actually operated on;
   * this check neither loads resources nor locks them, and is not authority for a later write.
   */
  async function requirePermission(request: PermissionRequest, connection = database): Promise<AuthorizationActor> {
    return (await forCurrentRequest(connection)).requirePermission(request)
  }

  return { can, requirePermission, forCurrentRequest, withCurrentRequest }
}
