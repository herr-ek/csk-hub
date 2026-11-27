import { type PositionCode, positionCodeKey } from "@csk-hub/shared/core/org-structure"
import type { MemberGroup } from "@/core/api-client/generated"
import { useTranslations } from "@/core/i18n/translations"

export { useGroupLabel } from "@/features/org-structure/group-label"

type PositionTitle = Pick<MemberGroup["positions"][number], "positionCode" | "name">

/** A Position's title in the reader's locale; Positions outside the catalogue keep their stored name. */
export function usePositionLabel() {
  const t = useTranslations("Groups.positionLabels")
  return ({ positionCode, name }: PositionTitle) =>
    positionCode ? t(positionCodeKey(positionCode as PositionCode)) : name
}
