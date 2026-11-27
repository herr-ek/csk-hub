import "server-only"

import { getFreshRequestSession } from "@/core/auth/request-session"
import { db } from "@/core/db"
import { createAuthorization } from "./authorization"

export type { AuthorizationDatabase, AuthorizationTransaction, RequestAuthorization } from "./authorization"
export { AUTHORIZATION_DENIED, AuthorizationDeniedError } from "./authorization"
export type { AuthorizationActor, PermissionAction, PermissionContext, PermissionRequest } from "./model"

const authorization = createAuthorization({ database: db, readSession: getFreshRequestSession })

export const { can, requirePermission, forCurrentRequest, withCurrentRequest } = authorization
