import "@fontsource-variable/inter"
import "@fontsource-variable/geist-mono"
import "./globals.css"
import { defaultLocale } from "@csk-hub/shared/core/i18n/locales"
import { QueryClientProvider } from "@tanstack/react-query"
import { ThemeProvider } from "@wrksz/themes"
import { lazy, StrictMode, Suspense } from "react"
import { createRoot } from "react-dom/client"
import { browserApiClient, reloadSessionOnUnauthenticatedCommand } from "@/core/api-client/browser"
import { capabilitiesQuery } from "@/core/api-client/capabilities"
import { sessionQuery } from "@/core/auth/session"
import { applyDocumentLocale, createAppTranslator, I18nProvider, loadMessages } from "@/core/i18n/I18nProvider"
import { readBrowserLocaleCookie, writeBrowserLocaleCookie } from "@/core/i18n/locale-cookie"
import { Toaster } from "@/shared/ui/base/toast"
import { AppRouterProvider, createAppRouter } from "./AppRouter"
import { createQueryClient } from "./query-client"
import { registerServiceWorker } from "./service-worker"

// Web Analytics page views, in Vercel builds only.
const Analytics = import.meta.env.VERCEL_ANALYTICS
  ? lazy(() => import("@vercel/analytics/react").then((m) => ({ default: m.Analytics })))
  : () => null

// The router waits for the locale, which translates its pages' titles. Until then there is no page
// to re-check.
let router: ReturnType<typeof createAppRouter> | undefined

// A read on screen or a command answering 401: reload the session and let the router re-check the
// page's access.
function onUnauthenticated() {
  void router?.options.context.reauthenticate().catch(() => {})
}
const queryClient = createQueryClient(onUnauthenticated, () => void router?.invalidate())
const sessionChanges = new BroadcastChannel("csk-hub:session-change")
sessionChanges.addEventListener("message", () => void queryClient.refetchQueries({ queryKey: sessionQuery.queryKey }))
import.meta.hot?.dispose(() => sessionChanges.close())
reloadSessionOnUnauthenticatedCommand(browserApiClient, onUnauthenticated)

/**
 * The signed-in User's saved locale, or null when signed out or when it can't be read in time.
 * Reads the session too, at the same time, so the router finds it cached.
 */
async function loadSavedLocale() {
  const [, capabilities] = await Promise.all([
    queryClient.ensureQueryData({ ...sessionQuery, retry: false }).catch(() => null),
    // A signed-out caller is answered 401, which means no saved locale.
    queryClient.ensureQueryData({ ...capabilitiesQuery, retry: false, networkMode: "always" }).catch(() => null)
  ])
  return capabilities?.locale ?? null
}

/** This browser's own choice, else the User's saved locale (kept as this browser's), else the default. */
async function resolveInitialLocale() {
  const browserChoice = readBrowserLocaleCookie()
  if (browserChoice) return browserChoice
  const saved = await loadSavedLocale()
  if (saved) writeBrowserLocaleCookie(saved)
  return saved ?? defaultLocale
}

const locale = await resolveInitialLocale()
const messages = await loadMessages(locale)
applyDocumentLocale(locale, messages)
router = createAppRouter(queryClient, () => sessionChanges.postMessage(null), {
  t: createAppTranslator(locale, messages)
})
registerServiceWorker()

createRoot(document.getElementById("root") as HTMLElement).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <I18nProvider initial={{ locale, messages }}>
        <ThemeProvider>
          <AppRouterProvider router={router} />
          <Toaster />
        </ThemeProvider>
        <Suspense fallback={null}>
          <Analytics />
        </Suspense>
      </I18nProvider>
    </QueryClientProvider>
  </StrictMode>
)
