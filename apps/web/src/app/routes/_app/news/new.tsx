import { createFileRoute } from "@tanstack/react-router"
import { load } from "@/app/pages"
import { pageTitle } from "@/core/navigation/page-title"
import { NewPostScreen, NewPostScreenSkeleton } from "@/features/posts"
import { composeOptionsQuery } from "@/features/posts/queries"

export const Route = createFileRoute("/_app/news/new")({
  staticData: { crumb: "newsCompose" },
  loader: ({ context, location }) => load(context, location, composeOptionsQuery),
  head: ({ match }) => pageTitle(match, match.context.t("Posts.writePost")),
  pendingComponent: NewPostScreenSkeleton,
  component: NewPostScreen
})
