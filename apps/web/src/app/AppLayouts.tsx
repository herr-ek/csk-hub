import { ROUTES } from "@csk-hub/shared/core/navigation/site"
import { useQuery, useQueryErrorResetBoundary } from "@tanstack/react-query"
import {
  createRootRouteWithContext,
  createRoute,
  type ErrorComponentProps,
  type NotFoundRouteProps,
  notFound,
  Outlet,
  redirect,
  useRouter
} from "@tanstack/react-router"
import { useEffect } from "react"
import { capabilitiesQuery } from "@/core/api-client/capabilities"
import { isUnavailable } from "@/core/api-client/result"
import { canonicalPathname, getRouteAccessDecision } from "@/core/auth/route-access"
import { sessionQuery, sessionScope, useSession } from "@/core/auth/session"
import { useLocaleControl } from "@/core/i18n/I18nProvider"
import { saveLocalePreference } from "@/core/i18n/locale-preference"
import { LocaleSwitcher } from "@/core/i18n/locale-switcher"
import { useTranslations } from "@/core/i18n/translations"
import { AppNavigation, AppQuickAccessBar } from "@/core/navigation/app-navigation"
import { Link } from "@/core/navigation/Routing"
import type { UnreadSources } from "@/core/navigation/unread-sources"
import type { AffectedReads } from "@/core/realtime/ActivityConnection"
import { ActivitySubscription } from "@/core/realtime/ActivitySubscription"
import { ThemeSwitch } from "@/core/theme/ThemeSwitch"
import { eventsQueryKey } from "@/features/events/queries"
import { conversationsQueryKey, useConversationUnreadCount } from "@/features/messaging/queries"
import { newsFeedQueryKey, postsQueryKey, postUnreadQueryKey, usePostUnreadCount } from "@/features/posts/queries"
import { CenteredPage } from "@/shared/layouts/centered-page"
import { buttonVariants } from "@/shared/ui/base/button"
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@/shared/ui/base/empty"
import { Spinner } from "@/shared/ui/base/spinner"
import type { RouterContext } from "./pages"
import { useDeploymentRecovery } from "./use-deployment-recovery"

/** Starts a browser without a locale choice in the member's saved locale, once it is known. */
function SavedLocale() {
  const saved = useQuery(capabilitiesQuery).data?.locale
  const { adoptSavedLocale } = useLocaleControl()
  useEffect(() => {
    if (saved !== undefined) void adoptSavedLocale(saved)
  }, [saved, adoptSavedLocale])
  return null
}

/** The unread counts beside the navigation links, from the features' cached unread reads. */
function useUnreadSources(): UnreadSources {
  return { messages: useConversationUnreadCount(), news: usePostUnreadCount() }
}

/**
 * The cached reads each real-time change affects. `unread.changed` is either feature's unread
 * state: the Conversations, and the News count and the feed's unread marks.
 * `notification.created` only shows its toast.
 */
const affectedReads: AffectedReads = ({ kind }) => {
  if (kind === "message.created" || kind === "conversation.changed") return [conversationsQueryKey]
  if (kind === "unread.changed") return [conversationsQueryKey, postUnreadQueryKey, newsFeedQueryKey]
  if (kind === "posts.changed") return [postsQueryKey]
  if (kind === "events.changed") return [eventsQueryKey]
  return []
}

/** The signed-in shell: navigation with unread badges, live updates, then the page. */
export function AppLayout() {
  const session = useSession()
  if (!session) return null
  return <SignedInLayout key={sessionScope(session)} />
}

function SignedInLayout() {
  const unreadSources = useUnreadSources()
  return (
    <>
      <SavedLocale />
      <ActivitySubscription affectedReads={affectedReads} />
      <AppNavigation unreadSources={unreadSources} />
      <Outlet />
      <AppQuickAccessBar unreadSources={unreadSources} />
    </>
  )
}

/** Sign-in, recovery and information pages. A signed-in member's locale choice is saved for them. */
export function PublicLayout() {
  const session = useSession()
  return (
    <CenteredPage>
      {session && <SavedLocale key={sessionScope(session)} />}
      <div className="flex w-full items-center gap-4 justify-between">
        <ThemeSwitch />
        <LocaleSwitcher persistLocale={session ? saveLocalePreference : undefined} />
      </div>
      <Outlet />
    </CenteredPage>
  )
}

function ErrorScreen({ title, description, retry }: { title: string; description: string; retry?: () => void }) {
  const t = useTranslations("Errors")
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center px-4 py-8">
      <Empty>
        <EmptyHeader>
          <EmptyTitle>
            <h1 className="font-heading text-2xl font-semibold">{title}</h1>
          </EmptyTitle>
          <EmptyDescription>{description}</EmptyDescription>
        </EmptyHeader>
        <EmptyContent className="flex-row justify-center">
          {retry ? (
            <button type="button" onClick={retry} className={buttonVariants()}>
              {t("retry")}
            </button>
          ) : null}
          <Link href={ROUTES.home} className={buttonVariants({ variant: retry ? "outline" : "default" })}>
            {t("home")}
          </Link>
        </EmptyContent>
      </Empty>
    </main>
  )
}

/** A missing page, or a resource the User may not see: the two look the same. */
export function NotFoundScreen() {
  const t = useTranslations("Errors")
  return <ErrorScreen title={t("notFoundTitle")} description={t("notFoundDescription")} />
}

/** A page the User's role does not open, such as administration for an ordinary member. */
export function ForbiddenScreen() {
  const t = useTranslations("Errors")
  return <ErrorScreen title={t("forbiddenTitle")} description={t("forbiddenDescription")} />
}

/** An unexpected failure, such as the API being unreachable. */
export function FailedScreen({ retry }: { retry: () => void }) {
  const t = useTranslations("Errors")
  return <ErrorScreen title={t("failedTitle")} description={t("failedDescription")} retry={retry} />
}

/** A page still loading its code or data, for pages without a loading state of their own. */
export function PendingScreen() {
  return (
    <main className="flex flex-1 items-center justify-center py-8">
      <Spinner />
    </main>
  )
}

/**
 * What a page the session's role does not open throws: a not-found carrying this, so the router
 * renders the forbidden screen in the page's place. A thrown `Error` would do the same, but the
 * router and React would report it in the console as a failure.
 */
const FORBIDDEN = { forbidden: true } as const

function MissingOrForbidden({ data }: NotFoundRouteProps) {
  return data === FORBIDDEN ? <ForbiddenScreen /> : <NotFoundScreen />
}

export function RouteError({ error, reset }: ErrorComponentProps) {
  const router = useRouter()
  const queries = useQueryErrorResetBoundary()
  const recovering = useDeploymentRecovery(error)
  if (isUnavailable(error)) return <NotFoundScreen />
  if (recovering) return <PendingScreen />
  return (
    <FailedScreen
      retry={() => {
        queries.reset()
        reset()
        void router.invalidate()
      }}
    />
  )
}

export const rootRoute = createRootRouteWithContext<RouterContext>()({
  beforeLoad: async ({ context, location }) => {
    const pathname = canonicalPathname(location.pathname)
    if (pathname !== location.pathname) {
      const suffix = location.href.match(/[?#].*$/)?.[0] ?? ""
      throw redirect({ href: pathname + suffix, replace: true })
    }
    const session = await context.queryClient.ensureQueryData(sessionQuery)
    const access = await getRouteAccessDecision(pathname, session, location.href)
    if (access.kind === "redirect") throw redirect({ href: access.location })
    return { access }
  },
  notFoundComponent: NotFoundScreen,
  errorComponent: RouteError
})

export const appLayout = createRoute({ getParentRoute: () => rootRoute, id: "app", component: AppLayout })
export const publicLayout = createRoute({ getParentRoute: () => rootRoute, id: "public", component: PublicLayout })

/**
 * The signed-in pages, below the shell so that a refused page still shows the navigation. Every
 * path no page claims lands here too and renders "Page not found".
 */
export const appPages = createRoute({
  getParentRoute: () => appLayout,
  id: "pages",
  beforeLoad: ({ context }) => {
    if (context.access.kind === "forbidden") throw notFound({ data: FORBIDDEN })
  },
  // A refused role, and a page's loader answering 403 or 404 with notFound(), render here, inside the shell.
  notFoundComponent: MissingOrForbidden,
  errorComponent: RouteError
})

export type SignedInRoute = typeof appPages
