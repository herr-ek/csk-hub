"use client"

import { useRouter } from "next/navigation"
import { useEffect } from "react"

/** How long the app must have been out of view before coming back refreshes it. */
const AWAY_MS = 30_000

/**
 * Refreshes server-rendered parts such as unread badges, which otherwise only change after the User's
 * own actions. Client state, such as an unsent draft, survives.
 */
export function RefreshOnReturn() {
  const router = useRouter()

  useEffect(() => {
    let hiddenAt: number | null = null
    function onVisibilityChange() {
      if (document.visibilityState === "hidden") {
        hiddenAt = Date.now()
      } else if (hiddenAt !== null && Date.now() - hiddenAt >= AWAY_MS) {
        hiddenAt = null
        router.refresh()
      }
    }
    document.addEventListener("visibilitychange", onVisibilityChange)
    return () => document.removeEventListener("visibilitychange", onVisibilityChange)
  }, [router])

  return null
}
