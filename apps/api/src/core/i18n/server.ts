import type { GroupLabelTranslator } from "@csk-hub/shared/core/org-structure/labels"

// next-intl resolved the request locale. The API has no locale binding yet, so only tests that
// replace this module can translate.
export async function getTranslations(_namespace: "Groups"): Promise<GroupLabelTranslator> {
  throw new Error("No request locale is bound for server translations.")
}
