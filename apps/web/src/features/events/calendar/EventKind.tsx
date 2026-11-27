import type { EventType, RehearsalKind } from "@csk-hub/shared/features/events/model"
import { useTranslations } from "@/core/i18n/translations"

export function EventKind({ type, rehearsalKind }: { type: EventType; rehearsalKind: RehearsalKind | null }) {
  const types = useTranslations("Events.types")
  const kinds = useTranslations("Events.calendar.rehearsalKinds")
  return rehearsalKind ? kinds(rehearsalKind) : types(type)
}
