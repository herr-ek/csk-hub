import { createFileRoute } from "@tanstack/react-router"
import { load } from "@/app/pages"
import { NewPostScreen, NewPostScreenSkeleton } from "@/features/posts"
import { composeOptionsQuery } from "@/features/posts/queries"

export const Route = createFileRoute("/_app/news/new")({
  loader: ({ context, location }) => load(context, location, composeOptionsQuery),
  pendingComponent: NewPostScreenSkeleton,
  component: NewPostScreen
})
