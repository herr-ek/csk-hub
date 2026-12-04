import { Link, useMatches } from "@tanstack/react-router"
import { Fragment, type ReactNode } from "react"
import { useTranslations } from "@/core/i18n/translations"
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator
} from "@/shared/ui/base/breadcrumb"
import { breadcrumbTrail } from "./breadcrumbs"

export interface PageBreadcrumbProps {
  /**
   * The page's own label when its data names it, such as a Post's title, below the route's
   * crumbs. Without it, the last crumb is the current page.
   */
  current?: ReactNode
}

/** The current page's place in the route tree (`breadcrumbTrail`). Render it first in the screen's main column. */
export function PageBreadcrumb({ current }: PageBreadcrumbProps) {
  const t = useTranslations("Navigation")
  const trail = breadcrumbTrail(useMatches())
  const links = current === undefined ? trail.slice(0, -1) : trail
  const last = trail.at(-1)
  const page = current ?? (last ? t(`routes.${last.label}`) : null)

  return (
    <Breadcrumb aria-label={t("breadcrumb")}>
      <BreadcrumbList className="flex-nowrap">
        {links.map(({ label, to }) => (
          <Fragment key={to}>
            <BreadcrumbItem className="shrink-0">
              <BreadcrumbLink render={<Link to={to} />}>{t(`routes.${label}`)}</BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
          </Fragment>
        ))}
        <BreadcrumbItem className="min-w-0">
          <BreadcrumbPage className="truncate">{page}</BreadcrumbPage>
        </BreadcrumbItem>
      </BreadcrumbList>
    </Breadcrumb>
  )
}
