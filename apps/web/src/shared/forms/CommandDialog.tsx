import { type UseMutationOptions, useMutation } from "@tanstack/react-query"
import { type FormEvent, type ReactElement, type ReactNode, useState } from "react"
import { type CommandError, commandState } from "@/shared/forms/command-state"
import { Button } from "@/shared/ui/base/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger
} from "@/shared/ui/base/dialog"
import { FieldError, FieldGroup } from "@/shared/ui/base/field"
import { toast } from "@/shared/ui/base/toast"

export type CommandDialogProps<Error extends string, Data = unknown> = {
  trigger: ReactElement
  title: string
  description?: ReactNode
  /** The command the dialog's form submits: a feature's mutation options, such as `renameGroupMutation`. */
  mutation: UseMutationOptions<Data, CommandError<Error>, FormData>
  /** Runs after a success, once the dialog has reported it and closed, such as leaving a deleted record's page. */
  onSuccess?: () => void
  submitLabel: string
  pendingLabel: string
  cancelLabel: string
  successMessage: string
  errorMessage: (error: Error) => string
  destructive?: boolean
  children: ReactNode
}

/**
 * A dialog holding one command: it shows the command's failure, or closes on success. Features
 * wrap it to fill in their own copy.
 */
export function CommandDialog<Error extends string, Data>({
  trigger,
  title,
  description,
  ...form
}: CommandDialogProps<Error, Data>) {
  const [open, setOpen] = useState(false)

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={trigger} />
      <DialogContent className="max-h-[calc(100dvh-2rem)] min-h-0 overflow-y-auto overscroll-contain">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description ? <DialogDescription>{description}</DialogDescription> : null}
        </DialogHeader>
        {/* Mounted only while open, so every opening starts from a clean command state. */}
        <CommandForm {...form} onClose={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  )
}

function CommandForm<Error extends string, Data>({
  mutation: options,
  submitLabel,
  pendingLabel,
  cancelLabel,
  successMessage,
  errorMessage,
  destructive,
  children,
  onSuccess,
  onClose
}: Omit<CommandDialogProps<Error, Data>, "trigger" | "title" | "description"> & { onClose: () => void }) {
  const mutation = useMutation(options)
  const state = commandState(mutation)
  const pending = mutation.isPending

  // Submitted by hand rather than through `action`: React resets an action form's fields when the
  // action settles, which would silently revert a choice the user is about to correct after an error.
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    mutation.mutate(new FormData(event.currentTarget), {
      onSuccess: () => {
        toast.add({ type: "success", title: successMessage })
        onClose()
        onSuccess?.()
      }
    })
  }

  return (
    <form onSubmit={submit} className="space-y-6">
      <FieldGroup>
        {children}
        <FieldError>{state.status === "error" ? errorMessage(state.error) : undefined}</FieldError>
      </FieldGroup>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" variant={destructive ? "destructive" : "default"} disabled={pending}>
          {pending ? pendingLabel : submitLabel}
        </Button>
        <DialogClose render={<Button type="button" variant="ghost" />}>{cancelLabel}</DialogClose>
      </div>
    </form>
  )
}
