import { createFileRoute } from "@tanstack/react-router"
import { load, parseUuid } from "@/app/pages"
import { PostScreen, PostScreenSkeleton } from "@/features/posts"
import { postQuery } from "@/features/posts/queries"

export const Route = createFileRoute("/_app/news/$postId/")({
  params: { parse: ({ postId }) => ({ postId: parseUuid(postId) }) },
  loader: ({ context, location, params }) => load(context, location, postQuery(params.postId)),
  pendingComponent: PostScreenSkeleton,
  component: PostRoute
})

function PostRoute() {
  const { postId } = Route.useParams()
  return <PostScreen postId={postId} />
}
