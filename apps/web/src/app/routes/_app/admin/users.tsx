import { createFileRoute } from "@tanstack/react-router"
import { load } from "@/app/pages"
import { UsersScreen, UsersScreenSkeleton } from "@/features/user-management"
import { usersQuery } from "@/features/user-management/queries"

export const Route = createFileRoute("/_app/admin/users")({
  loader: ({ context, location }) => load(context, location, usersQuery),
  pendingComponent: UsersScreenSkeleton,
  component: UsersScreen
})
