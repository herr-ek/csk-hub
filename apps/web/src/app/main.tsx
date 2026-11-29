import "@fontsource-variable/inter"
import "@fontsource-variable/geist-mono"
import "./globals.css"
import { QueryClientProvider } from "@tanstack/react-query"
import { RouterProvider } from "@tanstack/react-router"
import { ThemeProvider } from "@wrksz/themes"
import { lazy, StrictMode, Suspense } from "react"
import { createRoot } from "react-dom/client"
import { browserApiClient, reloadSessionOnUnauthenticatedCommand } from "@/core/api-client/browser"
import { reloadSession } from "@/core/auth/session"
import { applyDocumentLocale, I18nProvider, initialBrowserLocale, loadMessages } from "@/core/i18n/I18nProvider"
import { Toaster } from "@/shared/ui/base/toast"
import { createAppRouter } from "./AppRouter"
import { createQueryClient } from "./query-client"
import { registerServiceWorker } from "./service-worker"

// Vercel-only: Web Analytics page views, in Vercel builds only (see vite.config.ts).
const Analytics = import.meta.env.VERCEL_ANALYTICS
  ? lazy(() => import("@vercel/analytics/react").then((m) => ({ default: m.Analytics })))
  : () => null

// A read on screen or a command answering 401: reload the session and let the router re-check the
// page's access.
function onUnauthenticated() {
  void reloadSession(queryClient).then(() => router.invalidate())
}
const queryClient = createQueryClient(onUnauthenticated)
const router = createAppRouter(queryClient)
reloadSessionOnUnauthenticatedCommand(browserApiClient, onUnauthenticated)

const locale = initialBrowserLocale()
const messages = await loadMessages(locale)
applyDocumentLocale(locale, messages)
registerServiceWorker()

createRoot(document.getElementById("root") as HTMLElement).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <I18nProvider initial={{ locale, messages }}>
        <ThemeProvider>
          <RouterProvider router={router} />
          <Toaster />
        </ThemeProvider>
        <Suspense fallback={null}>
          <Analytics />
        </Suspense>
      </I18nProvider>
    </QueryClientProvider>
  </StrictMode>
)
