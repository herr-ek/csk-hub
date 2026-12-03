import { createFileRoute } from "@tanstack/react-router"
import { load } from "@/app/pages"
import { NotificationManagementScreen } from "@/features/notification-broadcast"
import { broadcastRecipientsQuery } from "@/features/notification-broadcast/queries"

export const Route = createFileRoute("/_app/admin/notifications")({
  loader: ({ context, location }) => load(context, location, broadcastRecipientsQuery()),
  component: NotificationManagementScreen
})
