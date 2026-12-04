import { useEffect, useState } from "react"

const entrySelector = 'script[type="module"][src]'
const reloadKey = "csk-hub.deployment-reload"
const preloadErrors = new WeakSet<Error>()
let pendingEntry: Promise<URL | undefined> | undefined

export function trackPreloadErrors() {
  window.addEventListener("vite:preloadError", (event) => {
    const error = (event as Event & { payload?: unknown }).payload
    if (error instanceof Error) preloadErrors.add(error)
  })
}

async function fetchDeployedEntry() {
  const response = await fetch("/", { cache: "no-store", signal: AbortSignal.timeout(5_000) })
  if (!response.ok) return
  const html = new DOMParser().parseFromString(await response.text(), "text/html")
  const source = html.querySelector(entrySelector)?.getAttribute("src")
  if (source) return new URL(source, response.url)
}

async function reloadIfUpdated(signal: AbortSignal) {
  try {
    const runningEntry = document.querySelector<HTMLScriptElement>(entrySelector)?.src
    if (!runningEntry || sessionStorage.getItem(reloadKey) === runningEntry) return false
    pendingEntry ??= fetchDeployedEntry().finally(() => {
      pendingEntry = undefined
    })
    const deployedEntry = await pendingEntry
    if (signal.aborted || deployedEntry?.origin !== location.origin || deployedEntry.href === runningEntry) return false

    // A navigation can still receive the old HTML. Allow a single automatic reload from that build.
    if (sessionStorage.getItem(reloadKey) === runningEntry) return false
    sessionStorage.setItem(reloadKey, runningEntry)
    location.reload()
    return true
  } catch {
    return false
  }
}

/** Check on a failed navigation, since Vite also reports failures while preloading links. */
export function useDeploymentRecovery(error: unknown) {
  const [checkedError, setCheckedError] = useState<Error>()
  const checking = error instanceof Error && preloadErrors.has(error) && checkedError !== error

  useEffect(() => {
    if (!checking) return
    const controller = new AbortController()
    let fallback: number | undefined
    void reloadIfUpdated(controller.signal).then((reloading) => {
      if (controller.signal.aborted) return
      if (reloading) fallback = window.setTimeout(() => setCheckedError(error), 5_000)
      else setCheckedError(error)
    })
    return () => {
      controller.abort()
      window.clearTimeout(fallback)
    }
  }, [checking, error])

  return checking
}
