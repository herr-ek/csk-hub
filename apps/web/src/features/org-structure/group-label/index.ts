import { formatGroupLabel, type GroupLabelInput } from "@csk-hub/shared/core/org-structure"
import type { GroupLabel } from "@/core/api-client/generated"
import { useTranslations } from "@/core/i18n/translations"

/** Names Groups in the reader's locale from the label parts the API sends. */
export function useGroupLabel() {
  const t = useTranslations("Groups")
  // The contract spells the shared enums as their string values.
  return (label: GroupLabel | GroupLabelInput) => formatGroupLabel(label as GroupLabelInput, t)
}
