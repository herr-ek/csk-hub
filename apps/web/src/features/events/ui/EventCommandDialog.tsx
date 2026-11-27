import type { EventCommandError } from "@csk-hub/shared/features/events/ui/command-state"
import { useTranslations } from "@/core/i18n/translations"
import { CommandDialog, type CommandDialogProps } from "@/shared/forms/CommandDialog"
import { useEventErrorMessage } from "./errors"

type EventCommandDialogProps = Omit<
  CommandDialogProps<EventCommandError>,
  "pendingLabel" | "cancelLabel" | "errorMessage"
>

export function EventCommandDialog(props: EventCommandDialogProps) {
  const t = useTranslations("Events")
  const common = useTranslations("Common")
  const errorMessage = useEventErrorMessage()

  return (
    <CommandDialog {...props} pendingLabel={t("working")} cancelLabel={common("cancel")} errorMessage={errorMessage} />
  )
}
