import { ORG_STRUCTURE_VIOLATIONS, type PositionCode } from "@csk-hub/shared/core/org-structure"
import type { GroupCommandState } from "@csk-hub/shared/features/org-structure/ui/command-state"
import type { VoiceDivision } from "@csk-hub/shared/features/voice/model"
import { useQueryClient } from "@tanstack/react-query"
import { useCallback } from "react"
import { browserApiClient as client } from "@/core/api-client/browser"
import { runCommand } from "@/core/api-client/command"
import { changeSingerVoice, endAppointment, fillPosition, leaveChoir, placeSinger } from "@/core/api-client/generated"
import type { ApiResult } from "@/core/api-client/result"
import { membersQueryKey } from "@/features/members/queries"
import { organisationQueryKey } from "../queries"

/**
 * A dialog action that sends its form through the API and reports it as the dialogs show it. After
 * a change, every organisation read and the member profiles, which show placements, refresh.
 */
export function useOrganisationAction(send: (formData: FormData) => Promise<ApiResult<unknown>>) {
  const queryClient = useQueryClient()
  return useCallback(
    async (_state: GroupCommandState, formData: FormData): Promise<GroupCommandState> => {
      const state = await runCommand(send(formData), ORG_STRUCTURE_VIOLATIONS)
      if (state.status === "success") {
        // Not awaited: the dialog reports its success before the refreshed reads replace it.
        void queryClient.invalidateQueries({ queryKey: organisationQueryKey })
        void queryClient.invalidateQueries({ queryKey: membersQueryKey })
      }
      return state
    },
    [send, queryClient]
  )
}

/** A field the command requires; a blank one travels empty, so the API refuses it as invalid. */
function text(formData: FormData, name: string) {
  const raw = formData.get(name)
  return typeof raw === "string" ? raw.trim() : ""
}

function optional(formData: FormData, name: string) {
  return text(formData, name) || undefined
}

/** Set only by a form that has told the Admin which Positions the change ends. */
function endsAppointments(formData: FormData) {
  return text(formData, "endAppointments") === "true"
}

export const sendPlaceSinger = (formData: FormData) =>
  placeSinger({
    client,
    path: { choirId: text(formData, "choirId") },
    body: {
      userId: text(formData, "userId"),
      voice: text(formData, "voice") as VoiceDivision,
      startDate: text(formData, "startDate")
    }
  })

export const sendChangeVoice = (formData: FormData) =>
  changeSingerVoice({
    client,
    path: { choirId: text(formData, "choirId"), userId: text(formData, "userId") },
    body: {
      voice: text(formData, "voice") as VoiceDivision,
      startDate: text(formData, "startDate"),
      endAppointments: endsAppointments(formData)
    }
  })

export const sendLeaveChoir = (formData: FormData) =>
  leaveChoir({
    client,
    path: { choirId: text(formData, "choirId"), userId: text(formData, "userId") },
    body: { lastDay: text(formData, "lastDay"), endAppointments: endsAppointments(formData) }
  })

export const sendFillPosition = (formData: FormData) => {
  const year = optional(formData, "organisationYear")
  return fillPosition({
    client,
    body: {
      userId: text(formData, "userId"),
      positionCode: text(formData, "positionCode") as PositionCode,
      contextGroupId: optional(formData, "contextGroupId"),
      organisationYear: year === undefined ? undefined : Number(year),
      replaces: optional(formData, "replaces"),
      startDate: text(formData, "startDate"),
      lastDay: optional(formData, "lastDay")
    }
  })
}

/** Without a last day, removes a holder who has not begun before today. */
export const sendVacatePosition = (formData: FormData) =>
  endAppointment({
    client,
    path: { appointmentId: text(formData, "appointmentId") },
    body: { lastDay: optional(formData, "lastDay") }
  })
