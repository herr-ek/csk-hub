import { createFileRoute } from "@tanstack/react-router"
import { load, parseUuid } from "@/app/pages"
import { pageTitle } from "@/core/navigation/page-title"
import { PostScreen, PostScreenSkeleton } from "@/features/posts"
import { postQuery } from "@/features/posts/queries"

export const Route = createFileRoute("/_app/news/$postId/")({
  params: { parse: ({ postId }) => ({ postId: parseUuid(postId) }) },
  loader: async ({ context, location, params }) => {
    const query = postQuery(params.postId)
    await load(context, location, query)
    const post = context.queryClient.getQueryData(query.queryKey)
    return { title: post?.title }
  },
  head: ({ match, loaderData }) => pageTitle(match, loaderData?.title),
  pendingComponent: PostScreenSkeleton,
  component: PostRoute
})

function PostRoute() {
  const { postId } = Route.useParams()
  return <PostScreen postId={postId} />
}
