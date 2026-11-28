import { NAME_MAX_LENGTH } from "@csk-hub/shared/features/org-structure/ui/limits"
import type { ReactElement } from "react"
import { useTranslations } from "@/core/i18n/translations"
import { InputField } from "@/shared/forms/fields"
import { Button } from "@/shared/ui/base/button"
import { sendArchiveGroup, sendCreateOtherGroup, sendRenameGroup, useOrganisationAction } from "../commands"
import { GroupCommandDialog } from "../group-command-dialog"

export function CreateOtherGroupDialog({ trigger }: { trigger: ReactElement }) {
  const t = useTranslations("OrgAdmin.committees")
  const groups = useTranslations("Groups")
  const action = useOrganisationAction(sendCreateOtherGroup)
  return (
    <GroupCommandDialog
      trigger={trigger}
      title={t("create")}
      description={t("createDescription")}
      action={action}
      submitLabel={groups("create")}
    >
      <InputField label={groups("name")} name="name" maxLength={NAME_MAX_LENGTH} required />
    </GroupCommandDialog>
  )
}

export function GroupNameActions({ groupId, name }: { groupId: string; name: string }) {
  const t = useTranslations("Groups")
  const rename = useOrganisationAction(sendRenameGroup)
  const archive = useOrganisationAction(sendArchiveGroup)
  return (
    <>
      <GroupCommandDialog
        trigger={
          <Button type="button" variant="ghost" size="sm">
            {t("rename")}
          </Button>
        }
        title={t("renameTitle", { name })}
        action={rename}
        submitLabel={t("rename")}
      >
        <input type="hidden" name="groupId" value={groupId} />
        <InputField label={t("name")} name="name" defaultValue={name} required maxLength={NAME_MAX_LENGTH} />
      </GroupCommandDialog>
      <GroupCommandDialog
        trigger={
          <Button type="button" variant="ghost" size="sm">
            {t("archive")}
          </Button>
        }
        title={t("archiveTitle", { name })}
        description={t("archiveDescription")}
        action={archive}
        submitLabel={t("archive")}
        destructive
      >
        <input type="hidden" name="groupId" value={groupId} />
      </GroupCommandDialog>
    </>
  )
}
