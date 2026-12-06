import { useMutation } from "@tanstack/react-query"
import { useTranslations } from "@/core/i18n/translations"
import { InputField } from "@/shared/forms/fields"
import { Button } from "@/shared/ui/base/button"
import { DialogClose } from "@/shared/ui/base/dialog"
import { FieldError, FieldGroup } from "@/shared/ui/base/field"
import { toast } from "@/shared/ui/base/toast"
import { addUserMutation } from "../mutations"

export function AddUserForm() {
  const t = useTranslations("Members")
  const common = useTranslations("Common")
  const addUser = useMutation(addUserMutation)

  // Settles with the mutation, so React resets the fields afterwards, as for any form action.
  async function submit(formData: FormData) {
    await addUser
      .mutateAsync(formData, {
        onSuccess: ({ delivery, email }) =>
          toast.add(
            delivery === "sent"
              ? { type: "success", title: t("inviteSent"), description: t("inviteSentDescription", { email }) }
              : { type: "warning", title: t("inviteNotSent"), description: t("inviteNotSentDescription", { email }) }
          )
      })
      .catch(() => undefined)
  }

  return (
    <form action={submit} className="space-y-6">
      <FieldGroup>
        <InputField label={common("name")} name="name" type="text" autoComplete="name" required />
        <InputField label={common("email")} name="email" type="email" autoComplete="email" required />
        <FieldError>{addUser.error ? t(`addErrors.${addUser.error.kind}`) : undefined}</FieldError>
      </FieldGroup>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={addUser.isPending}>
          {addUser.isPending ? t("adding") : t("add")}
        </Button>
        <DialogClose render={<Button type="button" variant="ghost" />}>{common("cancel")}</DialogClose>
      </div>
    </form>
  )
}
