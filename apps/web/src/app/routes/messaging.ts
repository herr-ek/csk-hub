import { createRoute } from "@tanstack/react-router"
import { createElement } from "react"
import { beforeSequence, conversationQuery, inboxQuery } from "@/features/messaging/queries"
import type { SignedInRoute } from "../AppLayouts"
import { load, requireUuid } from "../pages"
import { routeSearch, withLazyScreen } from "./lazy-screen"

const messaging = () => import("@/features/messaging")

/** `/messages` draws the inbox around its children: nothing chosen yet, or one conversation. */
export function messagingRoutes(parent: SignedInRoute) {
  const messagesRoute = withLazyScreen(
    createRoute({
      path: "/messages",
      getParentRoute: () => parent,
      loader: ({ context, location }) => load(context, location, inboxQuery)
    }),
    () => messaging().then((m) => ({ component: m.MessagesLayout, pendingComponent: m.MessagesScreenSkeleton }))
  )
  const conversationRoute = createRoute({
    path: "$conversationId",
    getParentRoute: () => messagesRoute,
    validateSearch: routeSearch,
    loaderDeps: ({ search }) => ({ search }),
    loader: ({ context, location, params, deps: { search } }) => {
      const conversationId = requireUuid(params.conversationId)
      return load(context, location, conversationQuery(conversationId, beforeSequence(search)))
    }
  })
  return [
    messagesRoute.addChildren([
      withLazyScreen(createRoute({ path: "/", getParentRoute: () => messagesRoute }), async () => ({
        component: (await messaging()).NoConversationChosen
      })),
      withLazyScreen(conversationRoute, async () => {
        const { ConversationPage, ConversationScreenSkeleton } = await messaging()
        return {
          component: function ConversationPageRoute() {
            const { conversationId } = conversationRoute.useParams()
            return createElement(ConversationPage, {
              conversationId,
              before: beforeSequence(conversationRoute.useSearch())
            })
          },
          pendingComponent: ConversationScreenSkeleton
        }
      })
    ])
  ] as const
}
