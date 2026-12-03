import { createFileRoute } from "@tanstack/react-router"
import { load } from "@/app/pages"
import { MemberProfileSkeleton, OwnProfilePage } from "@/features/members"
import { memberProfileQuery } from "@/features/members/queries"

export const Route = createFileRoute("/_app/me/")({
  loader: ({ context, location }) => load(context, location, memberProfileQuery(context.session.user.id)),
  pendingComponent: MemberProfileSkeleton,
  component: OwnProfilePage
})
