import { type RefObject, useEffect } from "react"

/**
 * Publishes the part of the screen the on-screen keyboard leaves visible as `--viewport-top` and `--viewport-height` on
 * `element`. iOS Safari doesn't shrink the page for the keyboard; it pans the page up instead,
 * which would carry a screen's floating top bar off the top.
 */
export function useVisibleViewport(element: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const viewport = window.visualViewport
    const target = element.current
    if (!viewport || !target) return
    const update = () => {
      target.style.setProperty("--viewport-top", `${viewport.offsetTop}px`)
      target.style.setProperty("--viewport-height", `${viewport.height}px`)
    }
    update()
    viewport.addEventListener("resize", update)
    viewport.addEventListener("scroll", update)
    return () => {
      viewport.removeEventListener("resize", update)
      viewport.removeEventListener("scroll", update)
    }
  }, [element])
}
