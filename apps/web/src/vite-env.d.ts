/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** True in a Vercel build, which loads Web Analytics. */
  readonly VERCEL_ANALYTICS: boolean
  readonly VITE_VAPID_PUBLIC_KEY?: string
}
