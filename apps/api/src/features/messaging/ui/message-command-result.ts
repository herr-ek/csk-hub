import "server-only"

import { MessagingAccessError } from "@csk-hub/shared/features/messaging/model/messaging-error"
import type { MessageCommandState } from "@csk-hub/shared/features/messaging/ui/composer/message-command-state"
import { AuthorizationDeniedError } from "@/core/authz"

export function messageCommandErrorState(error: unknown, text: string): MessageCommandState {
  return {
    status: "error",
    text,
    error:
      error instanceof MessagingAccessError
        ? error.kind
        : error instanceof AuthorizationDeniedError
          ? "sign-in-required"
          : "unexpected"
  }
}
