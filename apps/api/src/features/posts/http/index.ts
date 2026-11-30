import { createRouter } from "@/core/http"
import { registerPostComposeOptionsRoute, registerPostComposeRoutes, registerPostDraftsRoute } from "./compose"
import { registerPostFeedRoutes, registerPublishedPostRoute } from "./feed"
import { registerMarkPostReadRoute, registerPostUnreadRoute } from "./unread"

export const postsRouter = createRouter()

// Register fixed paths before /posts/{postId} so the Post page cannot claim them.
registerPostFeedRoutes(postsRouter)
registerPostDraftsRoute(postsRouter)
registerPostUnreadRoute(postsRouter)
registerPostComposeOptionsRoute(postsRouter)
registerPublishedPostRoute(postsRouter)
registerPostComposeRoutes(postsRouter)
registerMarkPostReadRoute(postsRouter)
