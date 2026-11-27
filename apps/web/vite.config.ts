import { fileURLToPath } from "node:url"
import { defineConfig, loadEnv } from "vite"

const path = (relative: string) => fileURLToPath(new URL(relative, import.meta.url))

/**
 * The web app: a static SPA in `dist`, served beside the API under one origin. In development Vite
 * proxies the API's paths to the API process (API_DEV_ORIGIN). It reads the repository's `.env`, as
 * the API does; only `VITE_` variables reach the browser.
 */
export default defineConfig(({ mode }) => {
  const envDir = path("../..")
  const env = { ...loadEnv(mode, envDir, ""), ...process.env }
  const proxy = { target: env.API_DEV_ORIGIN ?? "http://localhost:3101", xfwd: true }
  return {
    resolve: {
      alias: [
        { find: /^@\//, replacement: path("./src/") },
        { find: /^@csk-hub\/shared\//, replacement: path("../../packages/shared/src/") }
      ]
    },
    envDir,
    build: { outDir: "dist", emptyOutDir: true },
    server: {
      port: Number(env.WEB_DEV_PORT ?? 3100),
      strictPort: true,
      proxy: { "/api": proxy, "/.well-known": proxy }
    }
  }
})
