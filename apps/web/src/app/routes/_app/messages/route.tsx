import { createFileRoute } from "@tanstack/react-router"
import { load } from "@/app/pages"
import { MessagesLayout, MessagesScreenSkeleton } from "@/features/messaging"
import { inboxQuery } from "@/features/messaging/queries"

/** `/messages` draws the inbox around its children: nothing chosen yet, or one conversation. */
export const Route = createFileRoute("/_app/messages")({
  staticData: { crumb: "messages" },
  loader: ({ context, location }) => load(context, location, inboxQuery),
  pendingComponent: MessagesScreenSkeleton,
  component: MessagesLayout
})
