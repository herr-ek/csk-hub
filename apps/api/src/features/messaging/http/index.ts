import { createRouter } from "@/core/http"
import { handleMessagingError } from "./errors"
import { registerMembershipRoutes } from "./membership"
import { registerMessagesRoutes } from "./messages"
import { registerReadingRoutes } from "./reading"

export const messagingRouter = createRouter()

registerReadingRoutes(messagingRouter)
registerMessagesRoutes(messagingRouter)
registerMembershipRoutes(messagingRouter)
messagingRouter.onError(handleMessagingError)
