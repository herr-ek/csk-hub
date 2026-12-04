import { useSuspenseQuery } from "@tanstack/react-query"
import { linkOptions } from "@tanstack/react-router"
import { useTranslations } from "@/core/i18n/translations"
import { PageBreadcrumb } from "@/core/navigation/PageBreadcrumb"
import { usePageTitle } from "@/core/navigation/page-title"
import { ContentPage } from "@/shared/layouts/content-page"
import { Skeleton } from "@/shared/ui/base/skeleton"
import { composeOptionsQuery } from "../queries"
import { PostForm } from "./PostForm"
import { useComposeOptions } from "./post-address"
import { usePostCommands } from "./submit"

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
  const t = useTranslations("Posts")
  usePageTitle(t("writePost"))
  const { data } = useSuspenseQuery(composeOptionsQuery)
  const options = useComposeOptions()(data)
  const { createPost } = usePostCommands()
  return (
    <ContentPage>
      <PageBreadcrumb route="newsCompose" />
      <ComposeHeader />
      <PostForm
        options={options}
        action={createPost}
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
      <PageBreadcrumb route="newsCompose" />
      <ComposeHeader />
      <Skeleton className="h-56 w-full" />
    </ContentPage>
  )
}
