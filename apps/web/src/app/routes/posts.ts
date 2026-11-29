import {
  composeOptionsQuery,
  editablePostQuery,
  newsFeedQuery,
  newsSearch,
  ownDraftsQuery,
  postQuery
} from "@/features/posts/queries"
import { load, type Page, requireUuid } from "../pages"

const posts = () => import("@/features/posts")

export const postPages: Page[] = [
  {
    path: "/news",
    screen: () => posts().then((m) => ({ component: m.NewsScreen, pending: m.NewsScreenSkeleton })),
    loader: ({ context, location, search }) =>
      load(context, location, newsFeedQuery(newsSearch(search)), ownDraftsQuery)
  },
  {
    path: "/news/new",
    screen: () => posts().then((m) => ({ component: m.NewPostScreen, pending: m.NewPostScreenSkeleton })),
    loader: ({ context, location }) => load(context, location, composeOptionsQuery)
  },
  {
    path: "/news/$postId",
    screen: () => posts().then((m) => ({ component: m.PostScreen, pending: m.PostScreenSkeleton })),
    loader: ({ context, location, params }) => {
      const postId = requireUuid(params.postId)
      return load(context, location, postQuery(postId))
    }
  },
  {
    path: "/news/$postId/edit",
    screen: () => posts().then((m) => ({ component: m.EditPostScreen, pending: m.EditPostScreenSkeleton })),
    loader: ({ context, location, params }) => {
      const postId = requireUuid(params.postId)
      return load(context, location, editablePostQuery(postId))
    }
  }
]
