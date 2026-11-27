import { useTranslations } from "@/core/i18n/translations"
import type { EventType, RehearsalKind } from "../model"

export function EventKind({ type, rehearsalKind }: { type: EventType; rehearsalKind: RehearsalKind | null }) {
  const types = useTranslations("Events.types")
  const kinds = useTranslations("Events.calendar.rehearsalKinds")
  return rehearsalKind ? kinds(rehearsalKind) : types(type)
}
