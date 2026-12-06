# Web shell

The web app is a Vite React SPA (React Compiler, Tailwind) with TanStack Router and TanStack
Query. This folder is its composition root: the router, the query client, the layouts, the error
screens, the real-time read table and the list of pages. Features own their screens and queries; this folder only mounts
them.

| File | Holds |
| --- | --- |
| `main.tsx` | Start-up: query client, router, session sync, locale, theme, service worker. |
| `AppRouter.tsx` | The router: preloading, pending and error defaults, and query strings. |
| `routes/` | One file per page and layout, in TanStack Router's file-based routing. |
| `routeTree.gen.ts` | The route tree, generated from `routes/`. Do not edit it. |
| `pages.ts` | Shared loader helpers `load`, `requireCapability` and `parseUuid`. |
| `ErrorScreens.tsx` | The error, not-found, forbidden and pending screens, and `forbidden()`. |
| `realtime-reads.ts` | `affectedReads`: the cached reads each real-time event kind changes. |
| `SavedLocale.tsx` | Adopts the member's saved locale, in both layouts. |
| `query-client.ts` | Cache defaults, and refused reads dropping their cached data. |
| `screens/` | Public screens the shell owns itself. |

Run it with `bun run dev` (web on 3000, API on 3101). Vite proxies `/api` and `/.well-known`.
`bun run --cwd apps/web build` builds `dist/` without the API.

## Routes

The routes live in `routes/` (the paths are in `apps/web/tsr.config.json`). The Vite plugin
regenerates `routeTree.gen.ts` whenever the dev server or a build runs, and `bun typecheck` runs
`bun run routes` first so it checks links against the route files on disk; commit it with the route
files. `route-tree.test.ts` fails when it is out of date. A file's path is its URL, and a name
starting with `_` adds a layout without a URL segment:

| Route | Holds |
| --- | --- |
| `__root.tsx` | The locale-prefix redirect, the session and the tab title, for every route. |
| `_app.tsx` | The signed-in shell, with its unread badges. Signed-out callers go to sign-in. |
| `_app/<area>/…` | Signed-in pages, such as `_app/news/$postId/index.tsx` for `/news/<id>`. |
| `_app/<area>/route.tsx` | A section's breadcrumb, such as News above each Post. |
| `_app/$.tsx` | "Page not found" for a path no page claims, inside the shell. |
| `_app/admin/route.tsx` | Administration: "No access" for a non-Admin, inside the shell. |
| `_app/admin/events/route.tsx` | Events administration, for Admins who may administer Events. |
| `_public.tsx` | The public layout, for sign-in, recovery and information pages. |
| `_public/_sign-in.tsx` | Sign-in pages. Signed-in callers go to their landing page. |

A folder's `index.tsx` is the page at the folder's path. Use a folder with `index.tsx` instead of
a file when a page has pages below it (`news/$postId/index.tsx` beside `news/$postId/edit.tsx`):
a file named like a folder becomes that folder's layout. A folder's `route.tsx` is also its layout,
for options its pages share, such as a breadcrumb (`news/route.tsx`).

## Session and access

The Better Auth session loads at start (`sessionQuery` in `core/auth/session.ts`) and is reused
by every navigation. It is reloaded every hour while the app is open, which is how Better Auth
extends a session in use: API reads never extend it.

`core/auth/session-sync.ts` owns what happens when the signed-in identity may have changed.
`main.tsx` creates the query client and the router, then calls `connectSessionSync` once, and
`AppRouterProvider` puts what it returns in the router context as `sessionSync`. From then on:

- a read on screen answering 401 (the query cache sees it) or a command answering 401 (any request
  but a GET, the API client sees it) reloads the session and rechecks the current route. A 401
  from a read nobody watches, such as a preload, is left to the page's loader;
- when a reload finds a different identity or role, the cached reads of the previous one are
  dropped and the current route is rechecked;
- signing in or out in another open tab reloads the session in this one.

After signing in or out, call the function `useSessionChanged()` returns with the page to go to:
it tells the other open tabs, reloads the session in this tab, then opens the page. Call the one
`useReauthenticate()` returns after a 401 you handle yourself; an account-status event does the
same. A background refresh that confirms 403 or 404 discards cached data for that read
(`query-client.ts`).

Layout routes guard their pages in `beforeLoad`, before any page loads. The root route puts the
session in the router context, so every `beforeLoad` and `loader` reads it as `context.session`:

- a signed-out caller of a signed-in page, or of a path no page claims, goes to
  `/login?returnTo=<the page>` (`_app.tsx`; `_public/activate.tsx` does the same);
- a signed-in caller of a sign-in page goes to their landing page (`_public/_sign-in.tsx`),
  unless the page carries a signed OAuth request (`sig`) or a password-reset `token`;
- an administration path (`/admin/...`) for a non-Admin renders "No access" inside the shell
  (`_app/admin/route.tsx`);
- a path no page claims renders "Page not found" inside the shell (`_app/$.tsx`).

`route-guards.test.ts` opens the real route tree with a signed-out, member or Admin session.

These guards only shape navigation. The API checks authority again on every operation, and a 403
or 404 from a page's loader renders "Page not found", so a refused resource looks missing. A
`notFound()` renders in place of the nearest route with a `notFoundComponent` (only
`_app/admin/route.tsx` has one), else in place of the route that threw it; either way inside
its layout.

## Theme

The theme is this browser's choice of light, dark or system, kept in `localStorage` under
`theme`. A small script in `index.html`'s `<head>` sets the `dark` class and `color-scheme` on
`<html>` before the first paint, so a dark choice never shows a light start-up screen.
`core/theme/theme.ts` does the same once the app runs: `main.tsx` calls `watchTheme()`, which
follows the system setting while the choice is system and applies a choice made in another tab.
Components read and change the choice with `useTheme()`. When you change what the choice means,
change the script in `index.html` too; `e2e/theme.e2e.ts` checks the first paint.

## Data and instant navigation

Queries default to `staleTime: 0`, a 30-minute `gcTime` and no refetch on focus. A revisited page
renders its cached data at once and refreshes it in the background; the loading state shows only
when nothing is cached. Links (TanStack Router's `Link`) load the destination's code and data on
hover, focus or touch. Real-time events invalidate the queries they affect: add a
feature's query keys to `affectedReads` in `realtime-reads.ts` for the event kinds that change them
(see `apps/api/src/core/realtime/README.md`).

A paged collection is an `infiniteQueryOptions` read in the feature's `queries.ts`. The screen
reads it with `useSuspenseInfiniteQuery` and loads more in place with `fetchNextPage`, not through
a search parameter, so the member keeps their place (the News feed, a Conversation). A refetch
fetches every loaded page again, starting at the first page and following `getNextPageParam`, so
fetch the page that changes (the newest) first and make each later page follow from the one
before it. A Conversation, for example, opens on its newest Messages and loads older ones as next
pages, and its `select` puts them back in reading order. Keep `select` a module function, so it
does not run again on every render.

The instant-navigation journeys in `e2e/navigation.e2e.ts` cover this, including Home reusing
the upcoming Events read and the unfiltered News feed when available.

## Adding a page

1. **Queries.** Put the page's query options in the feature's `queries.ts`, for example
   `features/members/queries.ts`, reading through `read(...)` from `core/api-client/result` and
   the generated SDK functions, without passing a `client`. Route files import them from there, so
   that the screens stay in the chunk the router loads on demand; the architecture test allows
   importing a feature's `queries` module from outside it.
2. **Screen.** Export the screen (and optionally a skeleton for its first load) from the feature's
   `index.ts`. Read the data with `useSuspenseQuery(sameQuery)`. Take required path parameters as
   props. Start the main column with `PageBreadcrumb` for pages below a section; see
   [Titles and breadcrumbs](#titles-and-breadcrumbs).
3. **Route.** Add a file under `routes/` whose path is the page's URL, such as
   `routes/_app/news/$postId/index.tsx`, and run `bun run --cwd apps/web routes` (or `bun typecheck`) to add it to `routeTree.gen.ts`.
   Export `Route = createFileRoute(...)` with the `loader`, the screen as `component` and its
   skeleton as `pendingComponent`, and title the page with `head`. The Vite plugin splits the
   screen and skeleton into a chunk of their own, loaded on demand. For a path parameter, read `Route.useParams()` in a small component
   in the route file and pass it to the screen; see [a Post's page](routes/_app/news/$postId/index.tsx).
   For search parameters, see [Links, navigation and search](#links-navigation-and-search).
   `load` puts the queries in the cache, redirects on a 401 and renders the in-shell "Page not
   found" state on a 403 or 404. For a paged collection, pass
   `infiniteQueryOptions` so `load` loads its first page. Gate a page on a capability with
   `requireCapability` before loading it (in a layout's `beforeLoad` for a group of pages), and
   validate UUID IDs with `params: { parse }` and `parseUuid`. Guards run before the parsed
   parameters are checked, so outsiders get the same answer for any ID. User IDs are Better
   Auth's own, not UUIDs.
4. **Unread badge**, if the page has one: return the count from `useUnreadSources` in
   `routes/_app.tsx` under the destination's ID.
5. **Journey.** Add a happy path and an invalid, expired or denied path to `e2e/` (see
   [`e2e/README.md`](../../../../e2e/README.md)), and extend the instant-navigation journeys when
   the page is a navigation destination.

## Titles and breadcrumbs

Each page titles the browser tab in its route's `head`, which `<HeadContent />` in `__root.tsx`
renders. `pageTitle` (`core/navigation/page-title.ts`) formats it as "Page · CSK Hub"; a page
without a `head`, or one that failed to load, keeps the root's "CSK Hub". `head` cannot use hooks,
so it translates with the router context's `t`, which `AppRouterProvider` keeps in the active
locale; changing the locale runs every `head` again:

```ts
export const Route = createFileRoute("/_app/news/")({
  head: ({ match }) => pageTitle(match, match.context.t("Posts.title")),
  // ...
})
```

A page named by its data, such as a Post, returns the title from its `loader` and reads it in
`head`. The loader translates with `context.t`, as it also runs again when the locale changes:

```ts
loader: async ({ context, location, params }) => {
  const query = postQuery(params.postId)
  await load(context, location, query)
  return { title: context.queryClient.getQueryData(query.queryKey)?.title }
},
head: ({ match, loaderData }) => pageTitle(match, loaderData?.title),
```

The breadcrumb follows the route tree. A route names its place with `staticData: { crumb }`, a key
of `Navigation.routes`; `PageBreadcrumb` links every matched route with a crumb, from the top
section down (`breadcrumbTrail` in `core/navigation/breadcrumbs.ts`). Put a section's crumb in its
folder's `route.tsx`, so every page below it shows it. A page named by its data passes its label to
`PageBreadcrumb` as `current`; without it, the last crumb is the current page. When a page's
breadcrumb should not follow its address, give the route `crumbParents`, the crumbs above it: the
Event pages under `/admin/events` sit under Manage Events, and a Group's history returns them from
its loader, as the Group's type decides which page manages it. `route-meta.test.ts` checks the
trails and titles, and fails when a page below a section has no crumb of its own and isn't named by
its data, since its breadcrumb would show the section as the current page. A page that shows no
breadcrumb goes in that test's `withoutBreadcrumb` list instead.

## Links, navigation and search

Link with TanStack Router's `Link` and a route path, never a path built from strings. Path
parameters go in `params` and the query in `search`; both are type-checked against the route tree,
so a broken link fails `bun typecheck`:

```tsx
<Link to="/news/$postId" params={{ postId }}>…</Link>
<Link to="/admin/committees" search={{ committee: key, year }}>…</Link>
<Link to="." search={{ when: "past" }}>…</Link> {/* the current page with another query */}
```

Navigate from code with `useNavigate()`: `navigate({ to, params, search, replace, resetScroll })`.
Pass `href` instead only for an address that arrives as text: a sign-in's `returnTo`, an activity
notification's link, or a page carrying a signed OAuth request. To hand a link to another component,
build it with `linkOptions({ to, ... })` and type the prop `LinkOptions`, as `PostForm`'s `cancel`
and `YearStepper`'s `link` do. A path stored in data, such as a navigation destination, is an
`AppPath` (from `core/navigation/navigation-utils.ts`), never a `string`: `Link` accepts any
`string` without checking it. Redirect a signed-out caller with `throw loginRedirect(location.href)`. Read the current path with `useLocation({ select: (location) =>
location.pathname })`.

When a path must be text, such as a guard's `redirect({ href })` or the reset link the API emails,
check it with `satisfies RoutePath` (`core/navigation/navigation-utils.ts`), so it still fails
`bun typecheck` when the route moves. `ROUTES` in `@csk-hub/shared` lists only the URLs the server
sends to people (email, push, CLI); the web app never imports it, and the architecture test checks
that.

Each route with search parameters declares them with a zod `validateSearch`. Build each parameter
with `searchParam(schema)` or `firstSearchParam(schema)` from `core/navigation/search.ts`. A missing,
malformed or repeated value then reads as `undefined` instead of failing the page, and the browser
drops it from the address. Leave defaults out of the schema, because the router writes what the
schema returns back into the address; apply them where the value is used, as `eventListFilters`
does. A feature that owns the page keeps the schema in its `queries.ts`, beside the query it
drives (`eventListSearch`, `directorySearch`):

```ts
export const Route = createFileRoute("/_app/admin/board")({
  validateSearch: yearSearch,
  loaderDeps: ({ search }) => ({ year: search.year }),
  loader: ({ context, location, deps }) => load(context, location, boardRosterQuery(deps.year)),
  component: BoardRoute
})

function BoardRoute() {
  return <BoardScreen year={Route.useSearch().year} />
}
```

When a page stops reading a search parameter, redirect its old addresses in `beforeLoad`, as
the Conversation route does for `?before=`, so links people saved still open the page.

Read the search with `Route.useSearch()` in the route file and pass it to the screen, as with path
parameters. A form deep inside the screen may read it with `getRouteApi(id).useSearch()` instead,
as the sign-in forms do. `AppRouter.tsx` keeps query strings as plain text instead of TanStack
Router's JSON, so a signed OAuth request reaches the API exactly as signed. A form that must carry
that request forward reads it whole with `useLocation({ select: (location) => location.searchStr })`.

## Writes

Every write is a TanStack Query mutation. Its options live in the feature's `mutations.ts`, beside
`queries.ts`, as one `mutationOptions(...)` per command. Commands that share failure kinds and
reads are built with one helper, as in `features/events/mutations.ts`:

```ts
function eventMutation<Input, T>(send: (input: Input) => Promise<ApiResult<T>>) {
  return mutationOptions<T, CommandError<EventCommandError>, Input>({
    mutationFn: (input) => eventCommand(send(input)),
    onSuccess: (_data, _input, _context, { client }) => {
      void client.invalidateQueries({ queryKey: eventsQueryKey })
    }
  })
}

export const createLocationMutation = eventMutation((location: LocationInput) =>
  createLocation({ body: locationBody(location) })
)
```

- **`mutationFn`** calls the generated SDK function, without passing a `client`, and throws on
  failure. Wrap the call in `command` (`core/api-client/command.ts`). It resolves to what the API
  answered, or throws a `CommandError` (`shared/forms/command-state.ts`) whose `kind` the form
  translates: the domain kind the API named, a form's own kind for a 403, `invalid-input` for
  failed validation, or `unexpected`. Map an API error code to copy with `errorKind`
  (`GROUP_NAME_TAKEN` is `errors.group-name-taken` in the feature's catalogue namespace). The
  input is typed from the generated SDK: its body type, such as `LocationInput`, joined with the
  path parameters, such as `{ locationId: string } & LocationInput`. Normalise there what the
  form leaves loose, such as a blank optional field (`optionalText`, `shared/forms/values.ts`)
  or a name to trim.
- **`onSuccess`** invalidates only the query keys the feature owns, through the `client` that
  TanStack Query passes in, plus the public keys of a feature whose reads the write changes. For
  example, an org-structure change also refreshes `membersQueryKey`. Don't `return` or `await`
  the invalidation: the mutation would stay pending until the reads arrive, and refreshed reads
  can unmount the dialog that ran it before it reports success. Return it only when the screen
  must wait for fresh data, as `setEventLocationMutation` does so a Rehearsal shows the chosen
  Location until the saved one arrives.
- **Screen effects** go in the callbacks passed to `mutate(input, { onSuccess, onError })` in the
  component: a toast, closing a dialog, navigating, rotating messaging's idempotency key. They
  run once for each submission, and not at all if the component has unmounted. Don't watch the
  mutation's state in a `useEffect`.

A command dialog takes the options as `mutation={renameGroupMutation}`. `CommandDialog`
(`shared/forms/CommandDialog.tsx`) runs `useMutation`, shows the failure, and closes with a toast
on success. Its optional `onSuccess` runs after that, such as leaving a deleted Event's page.
`commandState(mutation)` reads a mutation as the `CommandState` that `CommandDialog`, `EventForm`
and the other command forms show.

### Forms

Forms use TanStack Form, through `useAppForm` from `shared/forms/form.tsx`. Its `defaultValues`
type the form, and `onSubmit` hands the typed `value` to the mutation, so the SDK's body types
reach every field. A renamed field fails to compile instead of failing with `VALIDATION_FAILED`.
Don't read a submitted `FormData`.

```tsx
<CommandDialog
  defaultValues={{ groupId, name }}
  mutation={renameGroupMutation}
  {...copy}
>
  {(form) => (
    <form.AppField name="name">
      {(field) => <field.InputField label={t("name")} maxLength={NAME_MAX_LENGTH} required />}
    </form.AppField>
  )}
</CommandDialog>
```

- **Values the form does not show**, such as the id of the record a command changes, go in
  `defaultValues` rather than in hidden inputs.
- **Fields** are the shared components bound to the form: `field.InputField`, `SelectField`,
  `DateField`, `DateTimeField` and `TextareaField`. They take the field's name and value from
  it. Use `form.Field` with a control's own `value` and change handler for anything else, such as
  `PersonPicker` or a `Switch`. The browser still checks `required`, `min` and `maxLength` before
  the form submits.
- **A field that follows another** changes in the first one's `listeners.onChange`, through
  `form.setFieldValue`, as picking a Choir picks the Person's voice in it. Read a value the
  component renders from with `useSelector(form.store, ...)`.
- **Parts of a form** in their own component use `withForm`, typed by the form's values, or
  `withFieldGroup` for fields that several forms share, such as `DatesField` in org-structure.
- **Submit** with `onSubmit`, `event.preventDefault()` and `form.handleSubmit()`. A failure
  keeps what was typed; reset the form yourself after a success if it should clear, as the
  message composer does. Pass a button's intent as submit meta, as the Post form's Publish
  button does (`form.handleSubmit({ publish })`).
- **An unsaved copy** follows the form's values from a form-level `listeners.onChange`, as
  `EventForm` does. `useUnsavedForm` (`shared/hooks/use-unsaved-form.ts`, or
  `useUserUnsavedForm` for a signed-in Member's form) keeps it in the tab's `sessionStorage`
  and holds any navigation away while it has changes that are not being saved, through the
  router's `useBlocker`. Render `LeaveUnsavedFormDialog` with its `leaving` so the Member can
  stay or leave; closing or reloading the tab gets the browser's own prompt. A save that
  navigates away goes through without asking once `saving` is called. Navigate with
  `ignoreBlocker: true` when the form's record is gone, as after deleting the Event or Post.

A 401 from any command reloads the session by itself. `refreshReads`
(`core/api-client/refresh.ts`) refreshes every read except the session. Only the activity stream
uses it, when it can't replay what this client missed; a write never does.
