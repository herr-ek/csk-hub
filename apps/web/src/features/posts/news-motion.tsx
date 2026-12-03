import { ROUTES } from "@csk-hub/shared/core/navigation/site"
import { useRouterState } from "@tanstack/react-router"
import { LoaderCircle, Search } from "lucide-react"
import { AnimatePresence, MotionConfig, motion } from "motion/react"
import type { FormEvent, ReactNode } from "react"
import { useTranslations } from "@/core/i18n/translations"
import { useAppRouter } from "@/core/navigation/Routing"
import { Button } from "@/shared/ui/base/button"

const swap = {
  initial: { opacity: 0, scale: 0.5, rotate: -90 },
  animate: { opacity: 1, scale: 1, rotate: 0 },
  exit: { opacity: 0, scale: 0.5, rotate: 90 },
  transition: { duration: 0.15 }
} as const

/** Searching navigates to the feed with the query in the address, so a search can be bookmarked. */
export function NewsSearchForm({ className, children }: { className?: string; children: ReactNode }) {
  const router = useAppRouter()
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const query = String(new FormData(event.currentTarget).get("query") ?? "").trim()
    void router.push(query ? `${ROUTES.news}?${new URLSearchParams({ query })}` : ROUTES.news)
  }
  return (
    <form role="search" onSubmit={submit} className={className}>
      {children}
    </form>
  )
}

export function NewsSearchButton() {
  const pending = useRouterState({ select: (state) => state.status === "pending" })
  const t = useTranslations("Posts")
  return (
    <MotionConfig reducedMotion="user">
      <Button type="submit" disabled={pending} aria-busy={pending}>
        <span className="grid size-4 place-items-center" aria-hidden="true">
          <AnimatePresence initial={false} mode="popLayout">
            <motion.span key={pending ? "pending" : "idle"} className="flex" {...swap}>
              {pending ? <LoaderCircle className="size-4 animate-spin" /> : <Search className="size-4" />}
            </motion.span>
          </AnimatePresence>
        </span>
        {t(pending ? "searching" : "search")}
      </Button>
    </MotionConfig>
  )
}

/**
 * Fades and lifts its content in when it first mounts. `order` is the place within the page
 * just loaded, so each new page of the feed staggers from its own top.
 */
export function Reveal({ order = 0, children }: { order?: number; children: ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        // Capped, so the last card of a long page does not trail in long after the first.
        transition={{ duration: 0.25, ease: "easeOut", delay: Math.min(order, 8) * 0.04 }}
      >
        {children}
      </motion.div>
    </MotionConfig>
  )
}
