import { createFileRoute } from "@tanstack/react-router"
import { load, parseUuid } from "@/app/pages"
import { pageTitle } from "@/core/navigation/page-title"
import { EditPostScreen, EditPostScreenSkeleton } from "@/features/posts"
import { editablePostQuery } from "@/features/posts/queries"

export const Route = createFileRoute("/_app/news/$postId/edit")({
  params: { parse: ({ postId }) => ({ postId: parseUuid(postId) }) },
  loader: async ({ context, location, params }) => {
    const query = editablePostQuery(params.postId)
    await load(context, location, query)
    const post = context.queryClient.getQueryData(query.queryKey)?.post
    if (!post) return { title: undefined }
    return {
      title: context.t(
        post.recalled ? "Posts.editRecalled" : post.state === "draft" ? "Posts.editDraft" : "Posts.editPublished"
      )
    }
  },
  head: ({ match, loaderData }) => pageTitle(match, loaderData?.title),
  pendingComponent: EditPostScreenSkeleton,
  component: EditPostRoute
})

function EditPostRoute() {
  const { postId } = Route.useParams()
  return <EditPostScreen postId={postId} />
}
