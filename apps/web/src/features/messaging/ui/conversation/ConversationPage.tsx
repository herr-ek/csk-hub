import { ConversationScreen } from "./screen"

/** `/messages/$conversationId`. */
export function ConversationPage({ conversationId }: { conversationId: string }) {
  return <ConversationScreen conversationId={conversationId} />
}
