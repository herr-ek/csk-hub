import { beforeSequence, conversationQuery, inboxQuery } from "@/features/messaging/queries"
import { load, type Page, requireUuid } from "../pages"

const messaging = () => import("@/features/messaging")

export const messagingPages: Page[] = [
  {
    path: "/messages",
    screen: () => messaging().then((m) => ({ component: m.MessagesScreen, pending: m.MessagesScreenSkeleton })),
    loader: ({ context, location }) => load(context, location, inboxQuery)
  },
  {
    path: "/messages/$conversationId",
    screen: () => messaging().then((m) => ({ component: m.ConversationPage, pending: m.ConversationScreenSkeleton })),
    loader: ({ context, location, params, search }) => {
      const conversationId = requireUuid(params.conversationId)
      return load(context, location, conversationQuery(conversationId, beforeSequence(search)))
    }
  }
]
