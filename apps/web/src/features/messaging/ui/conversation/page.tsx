import { useParam, useSearchParams } from "@/core/navigation/router"
import { beforeSequence } from "../../queries"
import { ConversationScreen } from "./screen"

/** `/messages/$conversationId`. */
export function ConversationPage() {
  const before = beforeSequence({ before: useSearchParams().getAll("before") })
  return <ConversationScreen conversationId={useParam("conversationId")} beforeSequence={before} />
}
