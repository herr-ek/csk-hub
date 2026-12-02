import { createRouter } from "@/core/http"
import { handleMessagingError } from "./errors"
import { conversationMembershipRouter } from "./membership"
import { messagesRouter } from "./messages"
import { conversationReadingRouter } from "./reading"

/** Conversations and their Messages, mounted under `/api/v1`. */
export const messagingRouter = createRouter()
  .route("/", conversationReadingRouter)
  .route("/", messagesRouter)
  .route("/", conversationMembershipRouter)
  .onError(handleMessagingError)
