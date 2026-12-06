import { useTranslations } from "@/core/i18n/translations"
import type { EventCommandError } from "@/features/events/ui/command-state"
import { CommandDialog, type CommandDialogProps } from "@/shared/forms/CommandDialog"
import { useEventErrorMessage } from "./errors"

type EventCommandDialogProps<Data> = Omit<
  CommandDialogProps<EventCommandError, Data>,
  "pendingLabel" | "cancelLabel" | "errorMessage"
>

export function EventCommandDialog<Data>(props: EventCommandDialogProps<Data>) {
  const t = useTranslations("Events")
  const common = useTranslations("Common")
  const errorMessage = useEventErrorMessage()

  return (
    <CommandDialog {...props} pendingLabel={t("working")} cancelLabel={common("cancel")} errorMessage={errorMessage} />
  )
}
