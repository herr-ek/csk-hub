#!/usr/bin/env bun
import { runCli } from "./cli"

// The release image's entrypoint, bundled to `/app/cli.js`: no development commands.
process.exit(await runCli(process.argv.slice(2)))
