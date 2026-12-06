import { NAME_MAX_LENGTH } from "@csk-hub/shared/features/org-structure/limits"
import { useTranslations } from "@/core/i18n/translations"
import { InputField } from "@/shared/forms/fields"
import { Button } from "@/shared/ui/base/button"
import { createGigGroupMutation } from "../../mutations"
import { GroupCommandDialog } from "../group-command-dialog"

export function CreateGigGroupDialog() {
  const t = useTranslations("OrgAdmin.gigGroups")
  const groups = useTranslations("Groups")
  return (
    <GroupCommandDialog
      trigger={<Button type="button">{t("create")}</Button>}
      title={t("create")}
      mutation={createGigGroupMutation}
      submitLabel={groups("create")}
    >
      <InputField label={groups("name")} name="name" maxLength={NAME_MAX_LENGTH} required />
    </GroupCommandDialog>
  )
}
