import { createFileRoute } from "@tanstack/react-router"
import { load } from "@/app/pages"
import { pageTitle } from "@/core/navigation/page-title"
import { UsersScreen, UsersScreenSkeleton } from "@/features/user-management"
import { usersQuery } from "@/features/user-management/queries"

export const Route = createFileRoute("/_app/admin/users")({
  staticData: { crumb: "adminUsers" },
  loader: ({ context, location }) => load(context, location, usersQuery),
  head: ({ match }) => pageTitle(match, match.context.t("Members.title")),
  pendingComponent: UsersScreenSkeleton,
  component: UsersScreen
})
