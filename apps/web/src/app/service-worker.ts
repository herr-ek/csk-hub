/**
 * Registers `public/service-worker.js` for the whole origin, so notification clicks and Web Push
 * reach the app. Push settings look the registration up again; registering twice is harmless.
 */
export function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return
  navigator.serviceWorker.register("/service-worker.js", { scope: "/", updateViaCache: "none" }).catch(() => {
    // Without a worker the app still works; only notifications are unavailable.
  })
}
