import {
  addGroupConversationMembers,
  leaveGroupConversation,
  renameGroupConversation,
  sendMessage,
  startConversation
} from "@csk-hub/api-client"
import { messagingErrorKinds } from "@csk-hub/shared/features/messaging/model/messaging-error"
import { type MutationFunctionContext, mutationOptions } from "@tanstack/react-query"
import { formText, formValues } from "@/core/api-client/form"
import { type ApiResult, errorKind } from "@/core/api-client/result"
import { CommandError } from "@/shared/forms/command-state"
import { conversationsQueryKey } from "./queries"
import type { MessageCommandError } from "./ui/composer/message-command-error"

type Sent = { conversationId: string }

/** Resolves to the Conversation the command changed, or throws the kind its form translates. */
async function messagingCommand(call: () => Promise<ApiResult<Sent>>): Promise<Sent> {
  let result: ApiResult<Sent>
  try {
    result = await call()
  } catch {
    throw new CommandError("unexpected")
  }
  if (result.data) return { conversationId: result.data.conversationId }
  if (result.response?.status === 401) throw new CommandError("sign-in-required")
  const kind = errorKind(result.error)
  throw new CommandError(messagingErrorKinds.find((known) => known === kind) ?? "unexpected")
}

/** Not awaited: the form reports its success before the refreshed Conversation re-renders. */
function refreshConversations(_data: unknown, _input: unknown, _context: unknown, { client }: MutationFunctionContext) {
  void client.invalidateQueries({ queryKey: conversationsQueryKey })
}

/**
 * Sends the composer's Message. A failed send keeps its idempotency key, so submitting again
 * retries the same Message rather than sending a second one.
 */
export const sendMessageMutation = mutationOptions<Sent, CommandError<MessageCommandError>, FormData>({
  mutationFn: (formData) =>
    messagingCommand(() =>
      sendMessage({
        path: { conversationId: formText(formData, "conversationId") },
        body: { text: formText(formData, "text"), idempotencyKey: formText(formData, "idempotencyKey") }
      })
    ),
  onSuccess: refreshConversations
})

/** The API picks the Conversation kind from the unique member count, as the form's labels do. */
export const startConversationMutation = mutationOptions<Sent, CommandError<MessageCommandError>, FormData>({
  mutationFn: async (formData) => {
    const body = {
      memberIds: formValues(formData, "memberIds"),
      text: formText(formData, "text"),
      name: formText(formData, "name"),
      idempotencyKey: formText(formData, "idempotencyKey")
    }
    if (!body.memberIds.length) throw new CommandError("recipient-required")
    return messagingCommand(() => startConversation({ body }))
  }
})

/** Renames, adds members to or leaves a Group Conversation, as the form's `operation` says. */
export const groupConversationMutation = mutationOptions<Sent, CommandError<MessageCommandError>, FormData>({
  mutationFn: async (formData) => {
    const path = { conversationId: formText(formData, "conversationId") }
    switch (formData.get("operation")) {
      case "add":
        return messagingCommand(() =>
          addGroupConversationMembers({ path, body: { memberIds: formValues(formData, "memberIds") } })
        )
      case "rename":
        return messagingCommand(() => renameGroupConversation({ path, body: { name: formText(formData, "name") } }))
      case "leave":
        return messagingCommand(() => leaveGroupConversation({ path }))
      default:
        throw new CommandError("conversation-unavailable")
    }
  },
  onSuccess: refreshConversations
})
