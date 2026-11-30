import { ConversationScreen } from "./screen"

/** `/messages/$conversationId`. */
export function ConversationPage({ conversationId, before }: { conversationId: string; before?: number }) {
  return <ConversationScreen conversationId={conversationId} beforeSequence={before} />
}
