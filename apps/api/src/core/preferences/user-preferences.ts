import { eq, sql } from "drizzle-orm"
import { type Database, db } from "@/core/db"
import { userPreferences } from "@/core/db/schema/user-preferences"
import {
  type UserPreferences,
  type UserPreferencesUpdate,
  userPreferencesSchema,
  userPreferencesUpdateSchema
} from "./schema"

/** Missing fields and rows receive defaults; malformed documents resolve to all defaults. */
export async function getUserPreferences(userId: string, database: Database = db): Promise<UserPreferences> {
  const [record] = await database
    .select({ preferences: userPreferences.preferences })
    .from(userPreferences)
    .where(eq(userPreferences.userId, userId))
    .limit(1)

  return userPreferencesSchema.parse(record?.preferences)
}

/**
 * Atomically merges fields, preserving the omitted ones. A malformed stored document is replaced by
 * the validated update instead of being merged into another invalid value.
 */
export async function updateUserPreferences(
  userId: string,
  input: UserPreferencesUpdate,
  database: Database = db
): Promise<void> {
  const preferences = userPreferencesUpdateSchema.parse(input)

  await database
    .insert(userPreferences)
    .values({ userId, preferences })
    .onConflictDoUpdate({
      target: userPreferences.userId,
      set: {
        preferences: sql`CASE
          WHEN jsonb_typeof(${userPreferences.preferences}) = 'object'
            THEN ${userPreferences.preferences} || excluded.preferences
          ELSE excluded.preferences
        END`
      }
    })
}
