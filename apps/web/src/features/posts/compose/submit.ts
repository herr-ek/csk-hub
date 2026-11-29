import { newsPostEditPath, newsPostPath } from "@csk-hub/shared/core/navigation/navigation-utils"
import { ROUTES } from "@csk-hub/shared/core/navigation/site"
import {
  type PostFormInput,
  parsePostTargets,
  postFormSchema,
  postRevisionSchema
} from "@csk-hub/shared/features/posts/compose/schemas"
import { validationMessageIds } from "@csk-hub/shared/shared/schemas"
import { useQueryClient } from "@tanstack/react-query"
import { browserApiClient as client } from "@/core/api-client/browser"
import { formText } from "@/core/api-client/form"
import {
  createPost as createPostRequest,
  discardDraft as discardDraftRequest,
  editPublishedPost as editPublishedPostRequest,
  type PostAudienceTarget,
  type RichTextDocument,
  saveDraft as saveDraftRequest,
  unpublishPost as unpublishPostRequest
} from "@/core/api-client/generated"
import { type ApiResult, errorCode } from "@/core/api-client/result"
import { useTranslations } from "@/core/i18n/translations"
import { useAppRouter } from "@/core/navigation/Routing"
import { toast } from "@/shared/ui/base/toast"
import { postsQueryKey } from "../queries"

/**
 * What the Member typed, echoed back so a rejected submission does not lose the post.
 * `body` is the editor's document as JSON, exactly as the hidden field carried it.
 */
export type PostFormValues = {
  title: string
  body: string
  publisherGroupId: string
  audienceAll: boolean
  targets: PostAudienceTarget[] | null
  revision?: string
}

export type PostFormError = "formInvalid" | "writeUnauthorized" | "saveFailed" | "postUnavailable" | "editConflict"

export type PostFormState =
  | { status: "idle" }
  | { status: "saved"; revision: number; values: PostFormValues }
  | {
      status: "error"
      error: PostFormError
      values: PostFormValues
      targetErrors?: number[]
      /** Set when a publish has no audience, so the Audience field shows why. */
      audienceRequired?: true
    }

/** Confirmed in a dialog rather than a form. */
export type PostCommand = "unpublish" | "discard"

export type PostCommandError =
  | "writeUnauthorized"
  | "unpublishFailed"
  | "discardFailed"
  | "postUnavailable"
  | "commandConflict"

export type PostCommandState = { status: "idle" } | { status: "error"; error: PostCommandError }

export type PostFormAction = (state: PostFormState, formData: FormData) => Promise<PostFormState>
export type PostCommandAction = (state: PostCommandState, formData: FormData) => Promise<PostCommandState>

type Saved = { id: string; revision: number }
type Recalled = Saved & { unpublishedTo: "own" | "author" | "group" }

/** Anything but an explicit publish keeps a draft. */
function publishRequested(formData: FormData): boolean {
  return formData.get("intent") === "publish"
}

function readValues(formData: FormData): PostFormValues {
  return {
    title: formText(formData, "title"),
    body: formText(formData, "body"),
    publisherGroupId: formText(formData, "publisherGroupId"),
    audienceAll: formData.get("audience") === "all",
    targets: parsePostTargets(String(formData.get("targets") ?? "[]")),
    revision: formData.has("revision") ? String(formData.get("revision")) : undefined
  }
}

type Issue = { path: (string | number)[]; code: string }

function validationIssues(error: unknown): Issue[] {
  if (typeof error === "object" && error && "issues" in error && Array.isArray(error.issues)) return error.issues
  return []
}

/** The incomplete audience rows a validation failure points at. */
function incompleteTargets(issues: Issue[]) {
  return issues.flatMap((issue) =>
    issue.code === validationMessageIds.audienceTargetIncomplete &&
    issue.path[0] === "targets" &&
    typeof issue.path[1] === "number"
      ? [issue.path[1]]
      : []
  )
}

/** A refused write as the form reports it. Validation the browser missed is reported like its own. */
export function postFormFailure(
  result: ApiResult<unknown>,
  values: PostFormValues
): Extract<PostFormState, { status: "error" }> {
  const status = result.response?.status
  if (status === 400) {
    const issues = validationIssues(result.error)
    const targetErrors = incompleteTargets(issues)
    const audienceRequired = issues.some((issue) => issue.code === validationMessageIds.audienceRequired)
    return {
      status: "error",
      error: "formInvalid",
      values,
      ...(targetErrors.length ? { targetErrors } : {}),
      ...(audienceRequired ? { audienceRequired: true as const } : {})
    }
  }
  const error: PostFormError =
    status === 403
      ? "writeUnauthorized"
      : status === 404
        ? "postUnavailable"
        : status === 409 && errorCode(result.error) === "POST_CHANGED"
          ? "editConflict"
          : "saveFailed"
  return { status: "error", error, values }
}

/** A refused confirmation as the dialog reports it. */
export function postCommandFailure(result: ApiResult<unknown>, command: PostCommand): PostCommandState {
  const status = result.response?.status
  const error: PostCommandError =
    status === 403
      ? "writeUnauthorized"
      : status === 404
        ? "postUnavailable"
        : status === 409
          ? "commandConflict"
          : command === "unpublish"
            ? "unpublishFailed"
            : "discardFailed"
  return { status: "error", error }
}

/**
 * The shared shape of every form submission: validate before sending, send the write, and hand
 * the Member their post back on any failure. A publish, or an edit of a published Post, must name
 * an audience; drafts may not. The API checks all of this again.
 */
async function submitPost(
  formData: FormData,
  audienceRequired: boolean,
  write: (content: PostFormInput) => Promise<ApiResult<Saved>>
): Promise<{ state: Extract<PostFormState, { status: "error" }> } | { saved: Saved; values: PostFormValues }> {
  const values = readValues(formData)
  const input = postFormSchema.safeParse(values)
  if (!input.success) {
    const targetErrors = input.error.issues.flatMap((issue) =>
      issue.message === validationMessageIds.audienceTargetIncomplete && typeof issue.path[1] === "number"
        ? [issue.path[1]]
        : []
    )
    return {
      state: { status: "error", error: "formInvalid", values, ...(targetErrors.length ? { targetErrors } : {}) }
    }
  }
  if (audienceRequired && !input.data.audienceAll && input.data.targets.length === 0)
    return { state: { status: "error", error: "formInvalid", values, audienceRequired: true } }

  let result: ApiResult<Saved>
  try {
    result = await write(input.data)
  } catch {
    return { state: { status: "error", error: "saveFailed", values } }
  }
  if (!result.response?.ok || !result.data) return { state: postFormFailure(result, values) }
  return { saved: result.data, values }
}

function requestBody({ title, body, publisherGroupId, audienceAll, targets }: PostFormInput) {
  return { title, body: body as RichTextDocument, publisherGroupId, audienceAll, targets }
}

/**
 * The Post form's and confirmation dialogs' actions, for `useActionState`. Each sends one write,
 * refreshes the cached Posts reads, and moves the Member on: a publish
 * opens the Post, a new Draft its editor, a recall or discard the feed.
 */
export function usePostCommands() {
  const router = useAppRouter()
  const queryClient = useQueryClient()
  const t = useTranslations("Posts")
  const refresh = () => queryClient.invalidateQueries({ queryKey: postsQueryKey })

  /** An existing Post write always carries a validated revision from the editor. */
  function existing(formData: FormData) {
    return postRevisionSchema.safeParse(formData.get("revision"))
  }

  const createPost: PostFormAction = async (_state, formData) => {
    const publish = publishRequested(formData)
    const result = await submitPost(formData, publish, (content) =>
      createPostRequest({ client, body: { ...requestBody(content), publish } })
    )
    if ("state" in result) return result.state
    await router.push(publish ? newsPostPath(result.saved.id) : newsPostEditPath(result.saved.id))
    void refresh()
    return { status: "idle" }
  }

  /** Saves the unpublished Post, or publishes it. A saved draft stays open, showing when it was saved. */
  const saveDraft =
    (postId: string): PostFormAction =>
    async (_state, formData) => {
      const revision = existing(formData)
      if (!revision.success) return { status: "error", error: "editConflict", values: readValues(formData) }
      const publish = publishRequested(formData)
      const result = await submitPost(formData, publish, (content) =>
        saveDraftRequest({
          client,
          path: { postId },
          body: { ...requestBody(content), publish, revision: revision.data }
        })
      )
      if ("state" in result) return result.state
      if (publish) {
        await router.push(newsPostPath(result.saved.id))
        void refresh()
        return { status: "idle" }
      }
      void refresh()
      return { status: "saved", revision: result.saved.revision, values: result.values }
    }

  /** Readers see the change at once. */
  const editPublishedPost =
    (postId: string): PostFormAction =>
    async (_state, formData) => {
      const revision = existing(formData)
      if (!revision.success) return { status: "error", error: "editConflict", values: readValues(formData) }
      const result = await submitPost(formData, true, (content) =>
        editPublishedPostRequest({
          client,
          path: { postId },
          body: { ...requestBody(content), revision: revision.data }
        })
      )
      if ("state" in result) return result.state
      await router.push(newsPostPath(result.saved.id))
      void refresh()
      return { status: "idle" }
    }

  async function confirm<Result>(
    command: PostCommand,
    formData: FormData,
    run: (revision: number) => Promise<ApiResult<Result>>,
    done: (result: Result) => void
  ): Promise<PostCommandState> {
    const revision = existing(formData)
    if (!revision.success) return { status: "error", error: "commandConflict" }
    let result: ApiResult<Result>
    try {
      result = await run(revision.data)
    } catch {
      return postCommandFailure({}, command)
    }
    if (!result.response?.ok) return postCommandFailure(result, command)
    // Leave first: the Post's own page and editor stop loading once it is recalled or discarded.
    await router.push(ROUTES.news)
    void refresh()
    if (result.data !== undefined) done(result.data)
    return { status: "idle" }
  }

  /**
   * Recall personal content to its private Draft or Group content to its shared recalled state,
   * and confirm which unpublished collection received it.
   */
  const unpublishPost =
    (postId: string): PostCommandAction =>
    (_state, formData) =>
      confirm<Recalled>(
        "unpublish",
        formData,
        (revision) => unpublishPostRequest({ client, path: { postId }, body: { revision } }),
        ({ unpublishedTo }) =>
          toast.add({
            type: "success",
            title: t("unpublishedTitle"),
            description: t(
              unpublishedTo === "group"
                ? "unpublishedToGroup"
                : unpublishedTo === "own"
                  ? "unpublishedToOwnDrafts"
                  : "unpublishedToAuthorDrafts"
            )
          })
      )

  /** The row is retained but hidden. */
  const discardDraft =
    (postId: string): PostCommandAction =>
    (_state, formData) =>
      confirm<unknown>(
        "discard",
        formData,
        (revision) => discardDraftRequest({ client, path: { postId }, body: { revision } }),
        () => {}
      )

  return { createPost, saveDraft, editPublishedPost, unpublishPost, discardDraft }
}
