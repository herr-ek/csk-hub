/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Vercel-only: true in a Vercel build, which loads Web Analytics (vite.config.ts). */
  readonly VERCEL_ANALYTICS: boolean
  readonly VITE_VAPID_PUBLIC_KEY?: string
}
