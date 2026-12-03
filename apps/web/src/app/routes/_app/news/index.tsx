import { createFileRoute } from "@tanstack/react-router"
import { load } from "@/app/pages"
import { NewsScreen, NewsScreenSkeleton } from "@/features/posts"
import { newsFeedQuery, newsSearch, ownDraftsQuery } from "@/features/posts/queries"

export const Route = createFileRoute("/_app/news/")({
  validateSearch: (search: { query?: string | string[] }) => ({ query: newsSearch(search) || undefined }),
  loaderDeps: ({ search }) => ({ query: search.query }),
  loader: ({ context, location, deps }) => load(context, location, newsFeedQuery(deps.query ?? ""), ownDraftsQuery),
  pendingComponent: NewsScreenSkeleton,
  component: NewsScreen
})
