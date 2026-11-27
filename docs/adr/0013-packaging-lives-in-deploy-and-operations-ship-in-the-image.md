---
status: proposed
---

# Packaging lives in `deploy/`, and the database CLI ships in the image

How the Hub is packaged and hosted lives in `deploy/`: the Dockerfile, the Compose files,
`stack.env.example`, the local stack, publish and deploy scripts and their README. We use
`deploy/` rather than `infrastructure/` because Bookie already does and the migration follows
Bookie's conventions. Vercel's two required root files, `vercel.json` and `api/index.mjs`, are
the exception.

Everything else keeps the home of what it is:

- One database CLI (`apps/api/src/cli`) serves local development and production maintenance, and
  ships in the API image. A maintainer can still reach production from a laptop with `--prod`,
  and a container's console reaches the database that container is configured for.
- Its guards judge the connection string actually used. Any database that is not on the machine
  needs a typed confirmation, or `--yes`, however it was chosen.
- Reset, seeds and the demo dataset live in `apps/api/scripts/dev`. They refuse any database that
  is not local and are not in the image.
- The default org structure belongs to the org-structure feature and is created once by an
  explicit bootstrap, never on deploy.
- Schema migrations live in `apps/api/drizzle/`, and `.dockerignore` stays at the repository root
  while that is the build context.

The API image serves both `migrate` and `api`: `migrate` applies pending migrations and
provisions the data-only runtime role as the schema owner, and `api` starts only after it
succeeds. The web app ships as its own image, a static Caddy server that also routes API paths to
`api`. drizzle-orm's migrator is the only runner (CLI, image and test databases); drizzle-kit is
kept for `generate`, `check` and Studio.

## Consequences

- Deploys never write default data. Group *types* (a schema enum) are the only system data
  found so far; anything later found to be mandatory gets a versioned data migration and rules
  protecting its invariants, not a "create what is missing" step.
- A build no longer checks production's migrations. On Vercel, a maintainer applies them with
  `bun run ops migrate --prod` before releasing a commit that needs them.
- Commands inside a stack's containers ask for confirmation too, because their database is not
  on the container; unattended jobs pass `--yes`.
- The Compose database is reached in plain text over the private network, which its connection
  string states with `sslmode=disable`. Every other remote database is verified against the
  Supabase CA.
- A persistent volume is not a backup. Backup and recovery responsibilities are agreed with GUD
  separately, before real data is stored.
