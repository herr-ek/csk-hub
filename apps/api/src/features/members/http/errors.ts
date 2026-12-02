import { answerDomainError, unauthenticated } from "@/core/http"
import { InactiveViewerError } from "../service"

/**
 * A caller deactivated between authentication and a member read counts as signed out, as on the
 * next request. The read services throw it, so the API registers this answer in
 * `api/domain-errors.ts`.
 */
export const inactiveViewerAnswer = answerDomainError(InactiveViewerError, (_error, c) => unauthenticated(c))
