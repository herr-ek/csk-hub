import { parseSafeInternalPath } from "@csk-hub/shared/core/navigation/navigation-utils"
import type { ActivityChange, ActivityEvent } from "@csk-hub/shared/core/realtime/events"
import { resolveActivityToastText } from "@csk-hub/shared/core/realtime/toast-text"
import { type QueryClient, type QueryKey, useQueryClient } from "@tanstack/react-query"
import { useLocation, useNavigate } from "@tanstack/react-router"
import { useEffect, useRef } from "react"
import { refreshReads } from "@/core/api-client/refresh"
import { useReauthenticate } from "@/core/auth/session-sync"
import { useTranslations } from "@/core/i18n/translations"
import { toast } from "@/shared/ui/base/toast"
import { listenToActivity } from "./activity-stream"
import { canPresentActivity } from "./presentation"

/** The cached reads an activity change affects, composed by the app from its features. */
export type AffectedReads = (change: ActivityChange, client: QueryClient) => QueryKey[]

/**
 * One SSE connection for this session (`GET /api/realtime/events`, frames as the contract's
 * `ActivityStreamFrame`). Each change invalidates the cached reads it affects, so pages on screen
 * refetch and others refresh when next shown; a stream that could not replay what this client
 * missed refreshes every read. Hidden clients never acknowledge notifications.
 */
export function ActivityConnection({ userId, affectedReads }: { userId: string; affectedReads: AffectedReads }) {
  const navigate = useNavigate()
  const reauthenticate = useReauthenticate()
  const queryClient = useQueryClient()
  const pathname = useLocation({ select: (location) => location.pathname })
  const older = useLocation({ select: (location) => "before" in location.search })
  const t = useTranslations("Realtime")
  const translate = useRef(t)
  translate.current = t
  const route = useRef({ pathname, older })
  route.current = { pathname, older }
  const affected = useRef(affectedReads)
  affected.current = affectedReads

  useEffect(() => {
    let disposed = false
    const deferred = new Map<string, ActivityEvent>()

    const invalidate = (change: ActivityChange) => {
      for (const queryKey of affected.current(change, queryClient)) void queryClient.invalidateQueries({ queryKey })
    }

    const present = async (event: ActivityEvent) => {
      const content = event.toast
      if (!content || !canPresentActivity(event, Date.now()) || document.visibilityState !== "visible" || disposed)
        return
      const href = parseSafeInternalPath(event.href)
      // The signed read marker acknowledges only after the refreshed timeline renders.
      if (event.kind === "message.created" && href === route.current.pathname && !route.current.older) return
      const key = `csk-activity:${userId}:${event.id}`
      const show = async () => {
        if (disposed || document.visibilityState !== "visible" || !canPresentActivity(event, Date.now())) return
        let alreadyShown = false
        try {
          alreadyShown = localStorage.getItem(key) !== null
        } catch {
          /* Storage can be disabled. */
        }
        if (!alreadyShown) {
          toast.add({
            id: event.id,
            title: (
              <span className="line-clamp-2 [overflow-wrap:anywhere]">
                {resolveActivityToastText(content.title, translate.current)}
              </span>
            ),
            description: content.description ? (
              <span className="line-clamp-2 [overflow-wrap:anywhere]">{content.description}</span>
            ) : undefined,
            ...(href
              ? { actionProps: { children: translate.current("open"), onClick: () => void navigate({ href }) } }
              : {})
          })
          try {
            localStorage.setItem(key, String(Date.now()))
          } catch {
            /* Best-effort cross-tab deduplication. */
          }
        }
        await fetch("/api/realtime/ack", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: event.id }),
          keepalive: true
        }).catch(() => undefined)
      }
      if (navigator.locks) await navigator.locks.request(key, show)
      else await show()
    }

    const close = listenToActivity(new EventSource("/api/realtime/events"), {
      activity(event) {
        invalidate(event)
        if (document.visibilityState !== "visible") {
          if (event.notify && deferred.size < 100) deferred.set(event.id, event)
          return
        }
        void present(event)
      },
      reset: () => void refreshReads(queryClient),
      // The account changed status or the session ended: establish who is signed in again.
      unauthorized: () => void reauthenticate()
    })
    // Notifications that arrived while hidden are shown once the page is visible again, if their
    // push deadline has not passed. Reads need no refresh here: the events already invalidated them.
    const resume = () => {
      if (document.visibilityState !== "visible") return
      for (const event of deferred.values()) void present(event)
      deferred.clear()
    }
    window.addEventListener("online", resume)
    window.addEventListener("focus", resume)
    document.addEventListener("visibilitychange", resume)
    // Keep deduplication storage bounded to the delivery retention period.
    try {
      for (const key of Object.keys(localStorage)) {
        if (
          key.startsWith(`csk-activity:${userId}:`) &&
          Number(localStorage.getItem(key)) < Date.now() - 7 * 86_400_000
        )
          localStorage.removeItem(key)
      }
    } catch {
      /* Optional storage. */
    }
    return () => {
      disposed = true
      close()
      window.removeEventListener("online", resume)
      window.removeEventListener("focus", resume)
      document.removeEventListener("visibilitychange", resume)
    }
  }, [navigate, reauthenticate, queryClient, userId])

  return null
}
