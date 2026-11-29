import { newsPostEditPath } from "@csk-hub/shared/core/navigation/navigation-utils"
import { POST_TITLE_MAX_LENGTH } from "@csk-hub/shared/features/posts/compose/schemas"
import { postDocument } from "@csk-hub/shared/features/posts/post-document"
import { type ReactNode, useActionState, useEffect, useState } from "react"
import { useFormStatus } from "react-dom"
import { useTranslations } from "@/core/i18n/translations"
import { Link } from "@/core/navigation/Routing"
import { RichTextEditor } from "@/features/rich-text"
import { InputField } from "@/shared/forms/fields"
import { Alert, AlertAction, AlertDescription } from "@/shared/ui/base/alert"
import { Button, buttonVariants } from "@/shared/ui/base/button"
import { Field, FieldError, FieldGroup, FieldTitle } from "@/shared/ui/base/field"
import { ConfirmPostCommand } from "./ConfirmPostCommand"
import { PostAddressFields } from "./PostAddressFields"
import type { PostComposeOptions } from "./post-address"
import type { PostCommandState, PostFormState } from "./submit"
import type { UnsavedPost } from "./use-unsaved-post"
import { useUnsavedPost } from "./use-unsaved-post"

const POST_BODY_LABEL_ID = "post-body-label"

type PostFormProps = {
  action: (state: PostFormState, formData: FormData) => Promise<PostFormState>
  /** A draft can be saved or published; a published Post can only be saved as it is. */
  stage: "draft" | "published" | "recalled"
  canPublish?: boolean
  initial?: UnsavedPost & { revision?: number; identityFixed?: boolean }
  header?: ReactNode
  discardAction?: (state: PostCommandState, formData: FormData) => Promise<PostCommandState>
  options: PostComposeOptions
  /**
   * Where unsaved changes are kept across a reload: the Post's id, or `"new"`, and the
   * version of the Post the form was loaded from.
   */
  unsaved: { slot: string; version: string }
  cancelHref: string
}

const NOTHING_WRITTEN = { title: "", body: undefined, publisherGroupId: null, audienceAll: false, targets: [] }

export function PostForm({
  action: submit,
  stage,
  canPublish = true,
  initial: latestInitial,
  header,
  discardAction,
  options,
  unsaved: storage,
  cancelHref
}: PostFormProps) {
  const t = useTranslations("Posts")
  const common = useTranslations("Common")
  // Keep the loaded revision while this editor is open: background activity must not replace unsaved work.
  const [initial, setInitial] = useState(latestInitial)
  const [state, action] = useActionState<PostFormState, FormData>(submit, { status: "idle" })
  const unsaved = useUnsavedPost({
    ...storage,
    version: initial?.revision === undefined ? storage.version : String(initial.revision),
    initial: initial ?? NOTHING_WRITTEN
  })
  const { saveFailed, saved } = unsaved
  // Only our own successful save advances this editor's baseline. Other saves produce a conflict.
  if (state.status === "saved" && initial?.revision !== state.revision) {
    setInitial({
      title: state.values.title,
      body: postDocument.parse(state.values.body) ?? undefined,
      publisherGroupId: state.values.publisherGroupId || null,
      audienceAll: state.values.audienceAll,
      targets: state.values.targets ?? [],
      revision: state.revision,
      identityFixed: initial?.identityFixed
    })
  }

  // Runs once per settled submission: a failure keeps the copy for the next attempt.
  useEffect(() => {
    if (state.status === "error") saveFailed()
    if (state.status === "saved") saved()
  }, [state, saveFailed, saved])

  // React resets the form once the action settles, so a rejected post survives only
  // if the action hands back what was typed. Short of that, the form starts from a
  // copy kept before a reload, and failing that, from the Post as saved.
  const rejected = state.status === "error" ? state.values : undefined
  const startedFrom = unsaved.restored ?? initial
  const title = rejected?.title ?? startedFrom?.title
  const body = rejected ? (postDocument.parse(rejected.body) ?? undefined) : startedFrom?.body
  // A restored copy arrives after the fields have mounted, and the editor only reads its
  // default once, so the fields start over whenever the copy comes or goes.
  const fieldsKey = `${initial?.revision ?? "new"}-${unsaved.restored ? "restored" : "saved"}`

  return (
    <>
      {header ? (
        <div className="flex flex-wrap items-start justify-between gap-4">
          {header}
          {discardAction && initial?.revision !== undefined ? (
            <ConfirmPostCommand revision={initial.revision} command="discard" action={discardAction} />
          ) : null}
        </div>
      ) : null}
      <form action={action} onSubmit={unsaved.saving} className="flex flex-col gap-6">
        {unsaved.restored && state.status === "idle" ? (
          <Alert>
            <AlertDescription>{t("unsavedRestored")}</AlertDescription>
            <AlertAction>
              <Button type="button" variant="outline" size="sm" onClick={unsaved.discard}>
                {t("discardUnsaved")}
              </Button>
            </AlertAction>
          </Alert>
        ) : null}
        {initial?.revision !== undefined ? <input type="hidden" name="revision" value={initial.revision} /> : null}
        <FieldGroup>
          <PostAddressFields
            key={`${fieldsKey}-${state.status}`}
            initial={{
              publisherGroupId: rejected ? rejected.publisherGroupId || null : (startedFrom?.publisherGroupId ?? null),
              audienceAll: rejected?.audienceAll ?? startedFrom?.audienceAll ?? false,
              targets: rejected?.targets ?? startedFrom?.targets ?? []
            }}
            options={options}
            identityFixed={initial?.identityFixed ?? false}
            onChange={unsaved.changeAddress}
            targetErrors={state.status === "error" ? state.targetErrors : undefined}
            audienceInvalid={state.status === "error" && state.audienceRequired === true}
          />
          <InputField
            key={fieldsKey}
            onChange={(event) => unsaved.changeTitle(event.target.value)}
            label={t("titleLabel")}
            name="title"
            type="text"
            defaultValue={title}
            maxLength={POST_TITLE_MAX_LENGTH}
            required
          />
          <Field className="min-h-64">
            <FieldTitle id={POST_BODY_LABEL_ID}>{t("bodyLabel")}</FieldTitle>
            <RichTextEditor
              key={fieldsKey}
              onChange={unsaved.changeBody}
              schema={postDocument}
              name="body"
              defaultValue={body}
              labelledBy={POST_BODY_LABEL_ID}
              placeholder={t("bodyPlaceholder")}
            />
          </Field>
          <FieldError>{state.status === "error" ? t(state.error) : undefined}</FieldError>
          {state.status === "error" && state.error === "editConflict" ? (
            <Link
              href={newsPostEditPath(storage.slot)}
              target="_blank"
              rel="noopener"
              className={buttonVariants({ variant: "outline" })}
            >
              {t("openLatest")}
            </Link>
          ) : null}
        </FieldGroup>
        <div className="flex flex-wrap items-center gap-3">
          <SubmitButtons stage={stage} canPublish={canPublish} />
          <Link href={cancelHref} className={buttonVariants({ variant: "ghost" })}>
            {common("cancel")}
          </Link>
        </div>
        {!canPublish ? <p className="text-sm text-muted-foreground">{t("cannotRepublish")}</p> : null}
      </form>
    </>
  )
}

/**
 * Pressing Enter in the title submits through the first button, so for a draft that is
 * Save draft: publishing only ever happens from the Publish button itself.
 */
function SubmitButtons({ stage, canPublish }: { stage: PostFormProps["stage"]; canPublish: boolean }) {
  const t = useTranslations("Posts")
  const { pending, data } = useFormStatus()
  const pendingIntent = pending ? data?.get("intent") : undefined

  if (stage === "published") {
    return (
      <Button type="submit" disabled={pending}>
        {pending ? t("savingChanges") : t("saveChanges")}
      </Button>
    )
  }

  return (
    <>
      <Button type="submit" name="intent" value="draft" variant="outline" disabled={pending}>
        {pendingIntent === "draft" ? t("savingDraft") : t(stage === "recalled" ? "saveRecalled" : "saveDraft")}
      </Button>
      {canPublish ? (
        <Button type="submit" name="intent" value="publish" disabled={pending}>
          {pendingIntent === "publish" ? t("publishing") : t("publish")}
        </Button>
      ) : null}
    </>
  )
}
