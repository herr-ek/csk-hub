import { type UseMutationOptions, useMutation } from "@tanstack/react-query"
import { type FormEvent, useId, useState } from "react"
import { useTranslations } from "@/core/i18n/translations"
import type { CommandError } from "@/shared/forms/command-state"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger
} from "@/shared/ui/base/alert-dialog"
import { Button } from "@/shared/ui/base/button"
import type { PostCommand, PostCommandError } from "../mutations"

const COPY = {
  unpublish: {
    label: "unpublish",
    pending: "unpublishing",
    title: "unpublishTitle",
    description: "unpublishDescription"
  },
  discard: { label: "discardDraft", pending: "discarding", title: "discardTitle", description: "discardDescription" }
} as const

/**
 * A button that asks before changing a Post's state for good — recalling a published Post,
 * throwing a draft away. `onDone` moves the Member on, and the dialog stays busy until it has. The
 * revision confirmed is the one shown when the dialog opened, even if a live refresh brings a newer one.
 */
export function ConfirmPostCommand<Data>({
  command,
  mutation: options,
  onDone,
  revision
}: {
  command: PostCommand
  revision: number
  mutation: UseMutationOptions<Data, CommandError<PostCommandError>, { revision: number }>
  onDone: (data: Data) => Promise<void>
}) {
  const t = useTranslations("Posts")
  const common = useTranslations("Common")
  const copy = COPY[command]
  const formId = useId()
  const [confirmedRevision, setConfirmedRevision] = useState<number | null>(null)
  const mutation = useMutation(options)
  const [leaving, setLeaving] = useState(false)
  const pending = mutation.isPending || leaving

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    mutation.mutate(
      { revision: confirmedRevision ?? revision },
      {
        onSuccess: async (data) => {
          setLeaving(true)
          await onDone(data)
        }
      }
    )
  }

  // The form sits outside the dialog so it adds no gap to the dialog's layout; the
  // confirm button reaches it through its `form` attribute.
  return (
    <>
      <form id={formId} onSubmit={submit} />
      <AlertDialog
        open={confirmedRevision !== null}
        onOpenChange={(open) => {
          if (!pending) setConfirmedRevision((confirmed) => (open ? (confirmed ?? revision) : null))
        }}
      >
        <AlertDialogTrigger render={<Button type="button" variant="outline" size="sm" />}>
          {t(copy.label)}
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t(copy.title)}</AlertDialogTitle>
            <AlertDialogDescription>{t(copy.description)}</AlertDialogDescription>
          </AlertDialogHeader>
          {mutation.error ? (
            <p role="alert" className="text-sm text-destructive">
              {t(mutation.error.kind)}
            </p>
          ) : null}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>{common("cancel")}</AlertDialogCancel>
            <AlertDialogAction type="submit" form={formId} variant="destructive" disabled={pending}>
              {pending ? t(copy.pending) : t(copy.label)}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
