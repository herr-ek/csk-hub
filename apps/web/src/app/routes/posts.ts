import { createLazyRoute, createRoute } from "@tanstack/react-router"
import {
  composeOptionsQuery,
  editablePostQuery,
  newsFeedQuery,
  newsSearch,
  ownDraftsQuery,
  postQuery
} from "@/features/posts/queries"
import type { SignedInRoute } from "../AppLayouts"
import { load, requireUuid } from "../pages"

const posts = () => import("@/features/posts")

export function postRoutes(parent: SignedInRoute) {
  return [
    createRoute({
      getParentRoute: () => parent,
      path: "/news",
      validateSearch: (search: { query?: string | string[] }) => ({ query: newsSearch(search) || undefined }),
      loaderDeps: ({ search }) => ({ query: search.query }),
      loader: ({ context, location, deps }) => load(context, location, newsFeedQuery(deps.query ?? ""), ownDraftsQuery)
    }).lazy(() =>
      posts().then((m) => createLazyRoute("/news")({ component: m.NewsScreen, pendingComponent: m.NewsScreenSkeleton }))
    ),
    createRoute({
      getParentRoute: () => parent,
      path: "/news/new",
      loader: ({ context, location }) => load(context, location, composeOptionsQuery)
    }).lazy(() =>
      posts().then((m) =>
        createLazyRoute("/news/new")({ component: m.NewPostScreen, pendingComponent: m.NewPostScreenSkeleton })
      )
    ),
    createRoute({
      getParentRoute: () => parent,
      path: "/news/$postId",
      loader: ({ context, location, params }) => load(context, location, postQuery(requireUuid(params.postId)))
    }).lazy(() =>
      posts().then((m) =>
        createLazyRoute("/news/$postId")({ component: m.PostScreen, pendingComponent: m.PostScreenSkeleton })
      )
    ),
    createRoute({
      getParentRoute: () => parent,
      path: "/news/$postId/edit",
      loader: ({ context, location, params }) => load(context, location, editablePostQuery(requireUuid(params.postId)))
    }).lazy(() =>
      posts().then((m) =>
        createLazyRoute("/news/$postId/edit")({
          component: m.EditPostScreen,
          pendingComponent: m.EditPostScreenSkeleton
        })
      )
    )
  ] as const
}
