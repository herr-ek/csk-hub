import { useMutation } from "@tanstack/react-query"
import { type FormEvent, useState } from "react"
import { useTranslations } from "@/core/i18n/translations"
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger
} from "@/shared/ui/base/alert-dialog"
import { Button } from "@/shared/ui/base/button"
import { groupConversationMutation } from "../../mutations"

export function LeaveGroupDialog({ conversationId }: { conversationId: string }) {
  const t = useTranslations("Messages")
  const common = useTranslations("Common")
  const [open, setOpen] = useState(false)
  const leave = useMutation(groupConversationMutation)
  const pending = leave.isPending
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    leave.mutate(new FormData(event.currentTarget), { onSuccess: () => setOpen(false) })
  }
  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (!pending) setOpen(next)
      }}
    >
      <AlertDialogTrigger render={<Button type="button" variant="destructive" className="w-fit max-w-full" />}>
        {t("leaveGroup")}
      </AlertDialogTrigger>
      <AlertDialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
        <AlertDialogHeader>
          <AlertDialogTitle>{t("confirmLeaveGroup")}</AlertDialogTitle>
          <AlertDialogDescription>{t("leaveGroupDescription")}</AlertDialogDescription>
        </AlertDialogHeader>
        <form onSubmit={submit} className="grid gap-3">
          <input type="hidden" name="operation" value="leave" />
          <input type="hidden" name="conversationId" value={conversationId} />
          {leave.error ? (
            <p role="alert" className="text-sm text-destructive">
              {t(leave.error.kind === "unexpected" ? "groupUpdateFailed" : `errors.${leave.error.kind}`)}
            </p>
          ) : null}
          <AlertDialogFooter className="flex-row flex-wrap justify-end">
            <AlertDialogCancel disabled={pending}>{common("cancel")}</AlertDialogCancel>
            <Button type="submit" variant="destructive" disabled={pending} className="w-fit max-w-full">
              {pending ? t("savingGroup") : t("leaveGroup")}
            </Button>
          </AlertDialogFooter>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  )
}
