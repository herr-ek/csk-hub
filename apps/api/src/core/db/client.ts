import { defineRelations } from "drizzle-orm"
import { drizzle } from "drizzle-orm/node-postgres"
import * as authSchema from "./schema/auth"
import { secureConnection } from "./tls"

/** A database client for one connection string. Creating it reads no environment and opens no connection. */
export function createDb(url: string) {
  return drizzle({
    connection: secureConnection(url),
    relations: { ...defineRelations(authSchema), ...authSchema.authRelations }
  })
}

export type Db = ReturnType<typeof createDb>
