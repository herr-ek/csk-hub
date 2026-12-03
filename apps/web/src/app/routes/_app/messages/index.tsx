import { createFileRoute } from "@tanstack/react-router"
import { load } from "@/app/pages"
import { MessagesScreen, MessagesScreenSkeleton } from "@/features/messaging"
import { inboxQuery } from "@/features/messaging/queries"

export const Route = createFileRoute("/_app/messages/")({
  loader: ({ context, location }) => load(context, location, inboxQuery),
  pendingComponent: MessagesScreenSkeleton,
  component: MessagesScreen
})
