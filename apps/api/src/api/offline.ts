import { db } from "@/core/db"
import type { ApiDependencies } from "@/core/http"

function unavailable(): never {
  throw new Error("This API was assembled without request dependencies")
}

/**
 * Dependencies for assembling the API when it will serve no authenticated request, as the
 * contract export does. Auth and request resolution throw when called; the database is the
 * application's client, which reads configuration and connects only on its first query.
 */
export const offlineDependencies: ApiDependencies = {
  auth: {
    handler: unavailable,
    authorizationServerMetadata: unavailable,
    setPassword: unavailable,
    describeConsentRequest: unavailable
  },
  authApi: {
    createUser: unavailable,
    signInMagicLink: unavailable,
    banUser: unavailable,
    unbanUser: unavailable,
    removeUser: unavailable,
    setRole: unavailable,
    getOpenIdConfig: unavailable,
    getOAuthClients: unavailable,
    rotateClientSecret: unavailable,
    adminUpdateOAuthClient: unavailable,
    adminCreateOAuthClient: unavailable
  },
  resolveRequest: unavailable,
  database: db,
  secret: "",
  scheduleDelivery: unavailable
}
