"use server"

import { AuthorizationDeniedError, requirePermission } from "@/core/authz"
import { db } from "@/core/db"
import type { Locale } from "@/core/i18n/locales"
import { updateUserPreferences } from "@/core/preferences"

/** Does not replace the member's other preferences. */
export async function updateLocalePreference(locale: Locale) {
  try {
    await db.transaction(async (tx) => {
      const actor = await requirePermission({ action: "app.access" }, tx)
      await updateUserPreferences(actor.userId, { locale }, tx)
    })
  } catch (error) {
    if (error instanceof AuthorizationDeniedError) return { success: false as const }
    throw error
  }
  return { success: true as const }
}
