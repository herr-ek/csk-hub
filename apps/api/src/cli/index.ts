#!/usr/bin/env bun
import { runCli } from "./cli"

// The release image's entrypoint: no development commands.
process.exit(await runCli(process.argv.slice(2)))
