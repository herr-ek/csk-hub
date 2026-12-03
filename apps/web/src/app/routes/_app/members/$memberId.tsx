import { createFileRoute } from "@tanstack/react-router"
import { load } from "@/app/pages"
import { MemberProfilePage, MemberProfileSkeleton } from "@/features/members"
import { memberProfileQuery } from "@/features/members/queries"

// Member IDs are Better Auth's own, not UUIDs.
export const Route = createFileRoute("/_app/members/$memberId")({
  loader: ({ context, location, params }) => load(context, location, memberProfileQuery(params.memberId)),
  pendingComponent: MemberProfileSkeleton,
  component: MemberProfileRoute
})

function MemberProfileRoute() {
  const { memberId } = Route.useParams()
  return <MemberProfilePage memberId={memberId} />
}
