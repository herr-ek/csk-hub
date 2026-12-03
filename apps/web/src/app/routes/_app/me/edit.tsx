import { createFileRoute } from "@tanstack/react-router"
import { load } from "@/app/pages"
import { EditOwnProfilePage, EditProfileSkeleton } from "@/features/members"
import { profileEditorQuery } from "@/features/members/queries"

export const Route = createFileRoute("/_app/me/edit")({
  loader: ({ context, location }) => load(context, location, profileEditorQuery(context.session.user.id)),
  pendingComponent: EditProfileSkeleton,
  component: EditOwnProfilePage
})
