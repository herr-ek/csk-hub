import { MAX_MESSAGE_BODY_LENGTH } from "@csk-hub/shared/features/messaging/model/message-body"
import { useMutation } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { ArrowUpIcon } from "lucide-react"
import { useState } from "react"
import { useTranslations } from "@/core/i18n/translations"
import { useAppForm } from "@/shared/forms/form"
import { Button } from "@/shared/ui/base/button"
import { useMessageScroller } from "@/shared/ui/base/message-scroller"
import { Textarea } from "@/shared/ui/base/textarea"
import { sendMessageMutation } from "../../mutations"
import { createMessageIdempotencyKey, nextMessageIdempotencyKey } from "../composer/idempotency-key"
import { submitOnEnter } from "../composer/submit-on-enter"

export function MessageComposer({ conversationId, readOnly }: { conversationId: string; readOnly: boolean }) {
  const t = useTranslations("Messages")
  const navigate = useNavigate()
  const { scrollToEnd } = useMessageScroller()

  const [idempotencyKey, setIdempotencyKey] = useState(createMessageIdempotencyKey)
  const send = useMutation(sendMessageMutation)
  const pending = send.isPending

  // A failed send keeps the text and the key, so sending again retries the same Message, unless the
  // API has already used the key for another one.
  const form = useAppForm({
    defaultValues: { text: "" },
    onSubmit: ({ value }) =>
      send.mutate(
        { conversationId, idempotencyKey, text: value.text },
        {
          onSuccess: ({ conversationId }) => {
            form.reset()
            setIdempotencyKey((currentKey) => nextMessageIdempotencyKey(currentKey))
            void navigate({
              to: "/messages/$conversationId",
              params: { conversationId },
              replace: true,
              resetScroll: false
            })
            scrollToEnd({ behavior: "smooth" })
          },
          onError: (error) => {
            if (error.kind === "idempotency-key-reused") setIdempotencyKey(nextMessageIdempotencyKey)
          }
        }
      )
  })

  if (readOnly) return <p className="text-sm text-muted-foreground">{t("readOnly")}</p>

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        void form.handleSubmit()
      }}
      className="grid gap-3"
    >
      <div className="relative">
        <form.Field name="text">
          {(field) => (
            <Textarea
              name={field.name}
              value={field.state.value}
              onChange={(event) => field.handleChange(event.target.value)}
              onBlur={field.handleBlur}
              className="pr-14"
              aria-label={t("messageLabel")}
              placeholder={t("messagePlaceholder")}
              required
              maxLength={MAX_MESSAGE_BODY_LENGTH}
              onKeyDown={(event) => submitOnEnter(event, pending)}
            />
          )}
        </form.Field>
        <Button
          type="submit"
          size="icon-sm"
          className="absolute right-3 bottom-3 rounded-full"
          disabled={pending}
          aria-label={pending ? t("sending") : t("sendMessage")}
          title={pending ? t("sending") : t("sendMessage")}
        >
          <ArrowUpIcon aria-hidden="true" />
        </Button>
      </div>
      {send.error ? (
        <p className="text-sm text-destructive" role="alert">
          {t(`errors.${send.error.kind}`)}
        </p>
      ) : null}
    </form>
  )
}
