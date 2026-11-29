import { newsPostPath } from "@csk-hub/shared/core/navigation/navigation-utils"
import { ROUTES } from "@csk-hub/shared/core/navigation/site"
import { useSuspenseQuery } from "@tanstack/react-query"
import { useTranslations } from "@/core/i18n/translations"
import { usePageTitle } from "@/core/navigation/page-title"
import { useParam } from "@/core/navigation/Routing"
import { ContentPage } from "@/shared/layouts/content-page"
import { Skeleton } from "@/shared/ui/base/skeleton"
import { PostTime } from "../PostTime"
import { editablePostQuery } from "../queries"
import { PostForm } from "./PostForm"
import { useComposeOptions } from "./post-address"
import { usePostCommands } from "./submit"

/** Someone else's draft, and a Post the reader may not change, look like no Post at all. */
export function EditPostScreen() {
  const t = useTranslations("Posts")
  const {
    data: { post, options }
  } = useSuspenseQuery(editablePostQuery(useParam("postId")))
  const composeOptions = useComposeOptions()(options)
  const commands = usePostCommands()
  const draft = post.state === "draft"
  const title = post.recalled ? t("editRecalled") : draft ? t("editDraft") : t("editPublished")
  usePageTitle(title)

  return (
    <ContentPage>
      <PostForm
        key={post.id}
        action={draft ? commands.saveDraft(post.id) : commands.editPublishedPost(post.id)}
        stage={post.recalled ? "recalled" : post.state}
        canPublish={!draft || post.permissions.publish}
        discardAction={post.permissions.discard ? commands.discardDraft(post.id) : undefined}
        header={
          <div>
            <h1 className="font-heading text-2xl font-semibold">{title}</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {draft ? (
                <>
                  {t("draftSaved")} <PostTime date={post.savedAt} withTime /> {t("bylineSeparator")}{" "}
                  {t(post.recalled ? "recalledDescription" : "draftDescription")}
                </>
              ) : (
                t("editPublishedDescription")
              )}
            </p>
          </div>
        }
        options={composeOptions}
        initial={post}
        unsaved={{ slot: post.id, version: String(post.revision) }}
        cancelHref={draft ? ROUTES.news : newsPostPath(post.id)}
      />
    </ContentPage>
  )
}

export function EditPostScreenSkeleton() {
  return (
    <ContentPage busy>
      <div className="flex flex-col gap-2">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-4 w-72" />
      </div>
      <div className="flex flex-col gap-3">
        <Skeleton className="h-9 w-full" />
        <Skeleton className="h-56 w-full" />
      </div>
    </ContentPage>
  )
}
