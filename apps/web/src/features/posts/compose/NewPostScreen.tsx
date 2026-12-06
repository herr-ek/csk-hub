import { useSuspenseQuery } from "@tanstack/react-query"
import { linkOptions, useNavigate } from "@tanstack/react-router"
import { useTranslations } from "@/core/i18n/translations"
import { PageBreadcrumb } from "@/core/navigation/PageBreadcrumb"
import { ContentPage } from "@/shared/layouts/content-page"
import { Skeleton } from "@/shared/ui/base/skeleton"
import { createPostMutation } from "../mutations"
import { composeOptionsQuery } from "../queries"
import { PostForm } from "./PostForm"
import { useComposeOptions } from "./post-address"

function ComposeHeader() {
  const t = useTranslations("Posts")
  return (
    <div>
      <h1 className="font-heading text-2xl font-semibold">{t("writePost")}</h1>
      <p className="mt-1 text-sm text-muted-foreground">{t("composeDescription")}</p>
    </div>
  )
}

export function NewPostScreen() {
  const { data } = useSuspenseQuery(composeOptionsQuery)
  const options = useComposeOptions()(data)
  const navigate = useNavigate()
  return (
    <ContentPage>
      <PageBreadcrumb />
      <ComposeHeader />
      <PostForm
        options={options}
        mutation={createPostMutation}
        // A publish opens the Post, and a new draft its editor.
        onSaved={({ id }, publish) =>
          navigate({ to: publish ? "/news/$postId" : "/news/$postId/edit", params: { postId: id } })
        }
        stage="draft"
        unsaved={{ slot: "new", version: "new" }}
        cancel={linkOptions({ to: "/news" })}
      />
    </ContentPage>
  )
}

export function NewPostScreenSkeleton() {
  return (
    <ContentPage busy>
      <PageBreadcrumb />
      <ComposeHeader />
      <Skeleton className="h-56 w-full" />
    </ContentPage>
  )
}
