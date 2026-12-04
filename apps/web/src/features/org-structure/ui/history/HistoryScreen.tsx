import { GroupType } from "@csk-hub/shared/core/org-structure"
import type { GroupHistory } from "@csk-hub/shared/features/org-structure/model"
import { useSuspenseQuery } from "@tanstack/react-query"
import { Link, linkOptions } from "@tanstack/react-router"
import { useTranslations } from "@/core/i18n/translations"
import { PageBreadcrumb } from "@/core/navigation/PageBreadcrumb"
import { usePageTitle } from "@/core/navigation/page-title"
import { committeeLink } from "@/features/org-structure/ui/command-state"
import { Badge } from "@/shared/ui/base/badge"
import { buttonVariants } from "@/shared/ui/base/button"
import { Skeleton } from "@/shared/ui/base/skeleton"
import { cn } from "@/shared/utils"
import { useGroupLabel } from "../../group-label"
import { groupHistoryQuery } from "../../queries"
import { PeopleProvider } from "../PeopleContext"
import { HistoryTabs } from "./HistoryTabs"

function managedOn({ id, type, organisationYear }: GroupHistory["group"]) {
  switch (type) {
    case GroupType.Choir:
    case GroupType.Section:
      return { route: "adminChoirs", link: linkOptions({ to: "/admin/choirs" }) } as const
    case GroupType.Board:
      return {
        route: "adminBoard",
        link: linkOptions({ to: "/admin/board", search: { year: organisationYear ?? undefined } })
      } as const
    case GroupType.GigGroup:
      return {
        route: "adminGigGroups",
        link: linkOptions({ to: "/admin/gig-groups/$groupId", params: { groupId: id } })
      } as const
    case GroupType.ParentsMeeting:
      return { route: "adminChoirPositions", link: linkOptions({ to: "/admin/choir-positions" }) } as const
    default:
      return {
        route: "adminCommittees",
        link: committeeLink(type === GroupType.Other ? id : type, organisationYear ?? undefined)
      } as const
  }
}

export function GroupHistoryScreen({ groupId }: { groupId: string }) {
  const history = useSuspenseQuery(groupHistoryQuery(groupId)).data
  const t = useTranslations("OrgAdmin.history")
  const groups = useTranslations("Groups")
  const routes = useTranslations("Navigation.routes")
  const groupLabel = useGroupLabel()
  const { group, people, sectionVoice, today } = history
  const name = groupLabel(group.label)
  usePageTitle(t("titleFor", { name }))
  const { route, link } = managedOn(group)
  return (
    <PeopleProvider people={people} today={today}>
      <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-8 sm:px-6 lg:px-8">
        <PageBreadcrumb route={route} current={t("titleFor", { name })} />
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="flex flex-wrap items-center gap-2 font-heading text-2xl font-semibold">
              {t("titleFor", { name })}
              {sectionVoice ? <Badge variant="outline">{sectionVoice}</Badge> : null}
              {group.active ? null : <Badge variant="secondary">{groups("archived")}</Badge>}
            </h1>
            <p className="mt-1 max-w-prose text-sm text-muted-foreground">
              {t(group.active ? "description" : "archivedDescription")}
            </p>
          </div>
          <Link {...link} className={cn(buttonVariants({ variant: "outline", size: "sm" }))}>
            {t("manage", { page: routes(route) })}
          </Link>
        </div>
        {/* Which view and period are shown belongs to one Group. */}
        <HistoryTabs key={group.id} history={history} />
      </main>
    </PeopleProvider>
  )
}

export function GroupHistoryScreenSkeleton() {
  const t = useTranslations("OrgAdmin.history")
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-8 sm:px-6 lg:px-8" aria-busy="true">
      <span className="sr-only">{t("loading")}</span>
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-64 w-full rounded-2xl" />
    </main>
  )
}
