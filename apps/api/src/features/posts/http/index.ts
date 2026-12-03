import { createRouter } from "@/core/http"
import { postComposeRouter } from "./compose"
import { postFeedRouter } from "./feed"
import { postUnreadRouter } from "./unread"

/** Posts, mounted under `/api/v1`. */
export const postsRouter = createRouter()
  .route("/", postComposeRouter)
  .route("/", postUnreadRouter)
  // Last, so its GET /posts/{postId} cannot claim /posts/drafts, /posts/unread or /posts/compose-options.
  .route("/", postFeedRouter)
