import { MAX_GROUP_NAME_LENGTH } from "@csk-hub/shared/features/messaging/model/group-conversation"
import { useMutation } from "@tanstack/react-query"
import { type FormEvent, useEffect, useRef, useState } from "react"
import { useTranslations } from "@/core/i18n/translations"
import { Button } from "@/shared/ui/base/button"
import { Input } from "@/shared/ui/base/input"
import { groupConversationMutation } from "../../mutations"
import { MemberSelection } from "../member-selection"

type Member = { id: string; name: string }
const operationLabels = {
  add: "addMembers",
  rename: "renameGroup"
} as const

export function GroupCommandForm({
  operation,
  conversationId,
  name,
  members = []
}: {
  operation: keyof typeof operationLabels
  conversationId?: string
  name?: string
  members?: Member[]
}) {
  const t = useTranslations("Messages")
  const common = useTranslations("Common")
  const nameInput = useRef<HTMLInputElement>(null)
  const [editing, setEditing] = useState(false)
  const [draftName, setDraftName] = useState(name ?? "")
  const [selected, setSelected] = useState<Member[]>([])
  const command = useMutation(groupConversationMutation)
  const pending = command.isPending
  const selectsMembers = operation === "add"
  const canRename = editing && draftName.trim().length > 0 && draftName.trim() !== (name ?? "").trim()
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    command.mutate(new FormData(event.currentTarget), {
      onSuccess: () => {
        setSelected([])
        setEditing(false)
        setDraftName(name ?? "")
      }
    })
  }
  useEffect(() => {
    if (editing) nameInput.current?.focus()
  }, [editing])
  return (
    <form onSubmit={submit} className="grid gap-3">
      <input type="hidden" name="operation" value={operation} />
      <input type="hidden" name="conversationId" value={conversationId ?? ""} />
      {operation === "rename" ? (
        <div className="grid gap-2">
          <label htmlFor={`group-name-${conversationId}`} className="text-sm font-medium">
            {t("groupName")}
          </label>
          <div className="flex items-center gap-2">
            <Input
              ref={nameInput}
              id={`group-name-${conversationId}`}
              name="name"
              value={editing ? draftName : (name ?? "")}
              onChange={(event) => setDraftName(event.target.value)}
              required
              maxLength={MAX_GROUP_NAME_LENGTH}
              disabled={!editing || pending}
              className="min-w-0 flex-1"
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="shrink-0"
              disabled={pending}
              onClick={() => {
                setDraftName(name ?? "")
                setEditing((current) => !current)
              }}
            >
              {editing ? common("cancel") : common("edit")}
            </Button>
          </div>
        </div>
      ) : null}
      {selectsMembers ? (
        <MemberSelection
          value={selected}
          onChange={setSelected}
          disabled={pending}
          excludedIds={members.map((member) => member.id)}
        />
      ) : null}
      {command.error ? (
        <p className="text-sm text-destructive" role="alert">
          {t(command.error.kind === "unexpected" ? "groupUpdateFailed" : `errors.${command.error.kind}`)}
        </p>
      ) : null}
      {command.isSuccess ? (
        <p role="status" className="text-sm text-muted-foreground">
          {t("groupUpdated")}
        </p>
      ) : null}
      {operation !== "rename" || editing ? (
        <Button
          type="submit"
          className="w-fit max-w-full justify-self-start whitespace-normal"
          variant="default"
          disabled={pending || (selectsMembers && selected.length === 0) || (operation === "rename" && !canRename)}
        >
          {pending ? t("savingGroup") : t(operationLabels[operation])}
        </Button>
      ) : null}
    </form>
  )
}
