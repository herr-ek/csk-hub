import { join } from "node:path"
import { Generator, getConfig } from "@tanstack/router-generator"

/**
 * Regenerates `src/app/routeTree.gen.ts` from the route files, as the Vite plugin does, so `typecheck` checks links
 * against the routes on disk without a dev server or build running first. It writes only when the tree changed.
 */
const root = join(import.meta.dir, "..")
await new Generator({ config: getConfig({ disableLogging: true }, root), root }).run()
