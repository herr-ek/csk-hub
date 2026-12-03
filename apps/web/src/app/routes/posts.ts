import { createRoute } from "@tanstack/react-router"
import { createElement } from "react"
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
import { withLazyScreen } from "./lazy-screen"

const posts = () => import("@/features/posts")

export function postRoutes(parent: SignedInRoute) {
  const postRoute = createRoute({
    getParentRoute: () => parent,
    path: "/news/$postId",
    loader: ({ context, location, params }) => load(context, location, postQuery(requireUuid(params.postId)))
  })
  const editPostRoute = createRoute({
    getParentRoute: () => parent,
    path: "/news/$postId/edit",
    loader: ({ context, location, params }) => load(context, location, editablePostQuery(requireUuid(params.postId)))
  })

  return [
    withLazyScreen(
      createRoute({
        getParentRoute: () => parent,
        path: "/news",
        validateSearch: (search: { query?: string | string[] }) => ({ query: newsSearch(search) || undefined }),
        loaderDeps: ({ search }) => ({ query: search.query }),
        loader: ({ context, location, deps }) =>
          load(context, location, newsFeedQuery(deps.query ?? ""), ownDraftsQuery)
      }),
      async () => {
        const { NewsScreen, NewsScreenSkeleton } = await posts()
        return { component: NewsScreen, pendingComponent: NewsScreenSkeleton }
      }
    ),
    withLazyScreen(
      createRoute({
        getParentRoute: () => parent,
        path: "/news/new",
        loader: ({ context, location }) => load(context, location, composeOptionsQuery)
      }),
      async () => {
        const { NewPostScreen, NewPostScreenSkeleton } = await posts()
        return { component: NewPostScreen, pendingComponent: NewPostScreenSkeleton }
      }
    ),
    withLazyScreen(postRoute, async () => {
      const { PostScreen, PostScreenSkeleton } = await posts()
      return {
        component: function PostPage() {
          const { postId } = postRoute.useParams()
          return createElement(PostScreen, { postId })
        },
        pendingComponent: PostScreenSkeleton
      }
    }),
    withLazyScreen(editPostRoute, async () => {
      const { EditPostScreen, EditPostScreenSkeleton } = await posts()
      return {
        component: function EditPostPage() {
          const { postId } = editPostRoute.useParams()
          return createElement(EditPostScreen, { postId })
        },
        pendingComponent: EditPostScreenSkeleton
      }
    })
  ] as const
}
