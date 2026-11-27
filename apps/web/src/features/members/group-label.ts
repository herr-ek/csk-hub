import {
  formatGroupLabel,
  type GroupLabelInput,
  type PositionCode,
  positionCodeKey
} from "@csk-hub/shared/core/org-structure"
import type { GroupLabel, MemberGroup } from "@/core/api-client/generated"
import { useTranslations } from "@/core/i18n/translations"

type PositionTitle = Pick<MemberGroup["positions"][number], "positionCode" | "name">

/** Names Groups in the reader's locale from the label parts the API sends. */
export function useGroupLabel() {
  const t = useTranslations("Groups")
  // The contract spells the shared enums as their string values.
  return (label: GroupLabel) => formatGroupLabel(label as GroupLabelInput, t)
}

/** A Position's title in the reader's locale; Positions outside the catalogue keep their stored name. */
export function usePositionLabel() {
  const t = useTranslations("Groups.positionLabels")
  return ({ positionCode, name }: PositionTitle) =>
    positionCode ? t(positionCodeKey(positionCode as PositionCode)) : name
}
