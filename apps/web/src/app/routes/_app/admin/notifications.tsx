import { createFileRoute } from "@tanstack/react-router"
import { load } from "@/app/pages"
import { pageTitle } from "@/core/navigation/page-title"
import { NotificationManagementScreen } from "@/features/notification-broadcast"
import { broadcastRecipientsQuery } from "@/features/notification-broadcast/queries"

export const Route = createFileRoute("/_app/admin/notifications")({
  staticData: { crumb: "adminNotifications" },
  loader: ({ context, location }) => load(context, location, broadcastRecipientsQuery()),
  head: ({ match }) => pageTitle(match, match.context.t("PushNotifications.managementTitle")),
  component: NotificationManagementScreen
})
