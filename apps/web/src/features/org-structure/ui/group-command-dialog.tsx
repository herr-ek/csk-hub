import { useTranslations } from "@/core/i18n/translations"
import type { GroupCommandError } from "@/features/org-structure/ui/command-state"
import { CommandDialog, type CommandDialogProps } from "@/shared/forms/CommandDialog"

type GroupCommandDialogProps<Data> = Omit<
  CommandDialogProps<GroupCommandError, Data>,
  "pendingLabel" | "cancelLabel" | "successMessage" | "errorMessage"
>

export function GroupCommandDialog<Data>(props: GroupCommandDialogProps<Data>) {
  const t = useTranslations("Groups")
  const common = useTranslations("Common")
  const errorMessage = useCommandErrorMessage()

  return (
    <CommandDialog
      {...props}
      pendingLabel={t("saving")}
      cancelLabel={common("cancel")}
      successMessage={t("saved")}
      errorMessage={errorMessage}
    />
  )
}

export function useCommandErrorMessage() {
  const t = useTranslations("Groups.errors")
  return (error: GroupCommandError) => t(error)
}
