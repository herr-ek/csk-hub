# Web shell

The web app is a Vite React SPA (React Compiler, Tailwind) with TanStack Router and TanStack
Query. This folder is its composition root: the router, the query client, the layouts, the error
screens and the list of pages. Features own their screens and queries; this folder only mounts
them.

| File | Holds |
| --- | --- |
| `main.tsx` | Start-up: locale, query client, router, theme, service worker. |
| `AppRouter.tsx` | Route tree assembly, the "Page not found" catch-all, and session recovery. |
| `pages.ts` | `Page` (one page's path, lazy screen and loader) and the loader helpers `load`, `requireCapability`, `requireUuid`. |
| `routes/<area>.ts` | Each area's pages. News uses native typed routes and the other areas use page lists. |
| `AppLayouts.tsx` | Root and layout routes, session and access guards, and error screens. |
| `query-client.ts` | Cache defaults, session-scoped reads, and 401 detection. |
| `screens/` | Public screens the shell owns itself. |

Run it with `bun run dev` (web on 3100, API on 3101; Vite proxies `/api` and `/.well-known`).
`bun run --cwd apps/web build` builds `dist/` without the API.

## Session and access

The Better Auth session loads at start (`sessionQuery` in `core/auth/session.ts`) and is reused
by every navigation. It is reloaded every hour while the app is open, which is how Better Auth
extends a session in use: API reads never extend it. Otherwise only sign-in, sign-out, a 401 from
a query or a command, and an account-status event reload it: call `useAppRouter().sessionChanged(href)` after signing in or
out, `reauthenticate()` after a 401 you handle yourself. When a reload finds a different identity or role, the app clears the old reads and rechecks
the current route. A background refresh that confirms 403 or 404 discards cached data for that read.

The router applies `core/auth/route-access.ts` before any page loads:

- a signed-out caller of a protected page goes to `/login?returnTo=<the page>`;
- a signed-in caller of a sign-in page (login, two-factor, forgot password, activation failed)
  goes to their landing page;
- an administration path (`/admin/...`) for a non-Admin renders "No access" inside the shell;
- a path no page claims renders "Page not found" inside the shell.

These guards only shape navigation. The API checks authority again on every operation, and a 403
or 404 from a page's loader renders "Page not found", so a refused resource looks missing.

## Data and instant navigation

Queries default to `staleTime: 0`, a 30-minute `gcTime` and no refetch on focus. A revisited page
renders its cached data at once and refreshes it in the background; the loading state shows only
when nothing is cached. Links (`Link` from `core/navigation/Routing`) load the destination's code
and data on hover, focus or touch. Real-time events invalidate the queries they affect: add a
feature's query keys to `affectedReads` in `AppLayouts.tsx` for the event kinds that change them
(see `apps/api/src/core/realtime/README.md`).

The instant-navigation journeys in `e2e/navigation.e2e.ts` cover this, including Home reusing
the upcoming Events read and the unfiltered News feed when available.

## Adding a page

1. **Queries.** Put the page's query options in the feature's `queries.ts`, for example
   `features/members/queries.ts`, reading through `read(...)` from `core/api-client/result` and
   the generated client with `browserApiClient`. Keep them out of screen modules: the router
   imports queries statically and screens lazily, and the architecture test allows importing a
   feature's `queries` module from outside it.
2. **Screen.** Export the screen (and optionally a skeleton for its first load) from the feature's
   `index.ts`. Read the data with `useSuspenseQuery(sameQuery)`; read path and query parameters
   with `useParam` and `useSearchParams` from `core/navigation/Routing` for a `Page` list, or use
   the typed route's hooks for native route declarations. Set the tab title with
   `usePageTitle`. Start the main column with `PageBreadcrumb` for pages in the menu hierarchy.
3. **Route.** Add the page to its area file in `routes/`, creating `routes/<area>.ts` and listing
   it in `routes/index.ts` for a new area:

   ```ts
   export const memberPages: Page[] = [
     {
       path: "/members/$memberId",
       screen: () =>
         import("@/features/members").then((m) => ({ component: m.MemberProfilePage, pending: m.MemberProfileSkeleton })),
       loader: ({ context, location, params }) => load(context, location, memberProfileQuery(params.memberId))
     }
   ]
   ```

   `screen` must be a dynamic `import()`: each feature becomes its own code chunk. `load` puts the
   queries in the cache (or answers from it), turns a 401 into the sign-in redirect and a 403 or
   404 into "Page not found", rendered inside the shell. For a paged collection, pass
   `infiniteQueryOptions` (as the News feed does, read with `useSuspenseInfiniteQuery`): `load`
   loads its first page. Gate a page on a capability with
   `requireCapability` before loading it, and validate UUID IDs with `requireUuid` after that gate,
   so outsiders get the same answer for any ID. User IDs are Better Auth's own, not UUIDs.
4. **Unread badge**, if the page has one: return the count from `useUnreadSources` in
   `AppLayouts.tsx` under the destination's ID.
5. **Journey.** Add a happy path and an invalid, expired or denied path to `e2e/` (see
   [`e2e/README.md`](../../../../e2e/README.md)), and extend the instant-navigation journeys when
   the page is a navigation destination.

## Writes

Call the generated client from the screen, with `browserApiClient`. For a command form, wrap the
call in `runCommand` (`core/api-client/command.ts`), which returns the `CommandState` that
`CommandDialog` and the feature forms show; `sendCommand` also keeps what the call answered, and
`useCommandAction` makes a form action that refreshes given reads after a success. Read submitted
fields with `formText`, `formValue`, `formValues` and `formFlag` (`core/api-client/form.ts`). Map an API error code to copy with `errorKind`
(`GROUP_NAME_TAKEN` is `errors.group-name-taken` in the feature's catalogue namespace). After a
write, invalidate the queries it changed, or call `useAppRouter().refresh()`. A 401 from any
command reloads the session by itself.
