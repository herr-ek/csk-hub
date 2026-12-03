import { createFileRoute } from "@tanstack/react-router"
import { load, parseUuid } from "@/app/pages"
import { EditPostScreen, EditPostScreenSkeleton } from "@/features/posts"
import { editablePostQuery } from "@/features/posts/queries"

export const Route = createFileRoute("/_app/news/$postId/edit")({
  params: { parse: ({ postId }) => ({ postId: parseUuid(postId) }) },
  loader: ({ context, location, params }) => load(context, location, editablePostQuery(params.postId)),
  pendingComponent: EditPostScreenSkeleton,
  component: EditPostRoute
})

function EditPostRoute() {
  const { postId } = Route.useParams()
  return <EditPostScreen postId={postId} />
}
