import { ROUTES } from "@csk-hub/shared/core/navigation/site"
import { useSession } from "@/core/auth/session"
import { useFormatter, useTranslations } from "@/core/i18n/translations"
import { usePageTitle } from "@/core/navigation/page-title"
import { Link } from "@/core/navigation/Routing"
import { ComingUpCard, NextEventCard } from "@/features/events"
import { LatestPostsCard } from "@/features/posts"
import { ContentPage } from "@/shared/layouts/content-page"
import { OverviewCardSkeleton } from "@/shared/layouts/overview-card"
import { Skeleton } from "@/shared/ui/base/skeleton"

const WIDE = "md:col-span-2"

export function HomeScreen() {
  const info = useTranslations("Public.info")
  usePageTitle()

  return (
    <ContentPage>
      <Greeting />
      <div className="grid gap-4 md:grid-cols-2">
        <NextEventCard className={WIDE} />
        <ComingUpCard />
        <LatestPostsCard />
      </div>
      <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted-foreground">
        <Link href={ROUTES.privacy} className="underline underline-offset-4">
          {info("privacyTitle")}
        </Link>
        <Link href={ROUTES.support} className="underline underline-offset-4">
          {info("supportTitle")}
        </Link>
      </div>
    </ContentPage>
  )
}

function Greeting() {
  const session = useSession()
  const t = useTranslations("HomePage")
  const format = useFormatter()
  const firstName = session?.user.name.trim().split(/\s+/)[0]

  return (
    <div>
      <h1 className="font-heading text-2xl font-semibold">
        {firstName ? t("greeting", { name: firstName }) : t("greetingAnonymous")}
      </h1>
      <p className="mt-1 text-sm text-muted-foreground first-letter:uppercase">
        {format.dateTime(new Date(), { weekday: "long", day: "numeric", month: "long" })}
      </p>
    </div>
  )
}

export function HomeScreenSkeleton() {
  return (
    <ContentPage busy>
      <div className="flex flex-col gap-2">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-4 w-32" />
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <OverviewCardSkeleton rows={1} className={WIDE} />
        <OverviewCardSkeleton rows={4} />
        <OverviewCardSkeleton />
      </div>
    </ContentPage>
  )
}
