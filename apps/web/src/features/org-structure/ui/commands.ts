import { type GroupType, ORG_STRUCTURE_VIOLATIONS, type PositionCode } from "@csk-hub/shared/core/org-structure"
import type { GroupCommandState } from "@csk-hub/shared/features/org-structure/ui/command-state"
import type { VoiceDivision, VoiceFamily } from "@csk-hub/shared/features/voice/model"
import { useQueryClient } from "@tanstack/react-query"
import { useCallback } from "react"
import { browserApiClient as client } from "@/core/api-client/browser"
import { runCommand } from "@/core/api-client/command"
import {
  addOrganisationGroupMembers,
  archiveGroup,
  changeSingerVoice,
  correctAppointment,
  correctMembership,
  createGigGroup,
  createOtherGroup,
  endAppointment,
  fillPosition,
  type GigGroupRefill,
  leaveChoir,
  placeSinger,
  recordAppointment,
  recordMembership,
  refillGigGroup,
  removeGroupMember,
  renameGroup
} from "@/core/api-client/generated"
import type { ApiResult } from "@/core/api-client/result"
import { membersQueryKey } from "@/features/members/queries"
import { organisationQueryKey } from "../queries"

/**
 * An action that sends its input, a dialog's form unless it says otherwise, through the API and
 * reports it as the dialogs show it. After a change, every organisation read and the member
 * profiles, which show placements, refresh.
 */
export function useOrganisationAction<Input = FormData>(send: (input: Input) => Promise<ApiResult<unknown>>) {
  const queryClient = useQueryClient()
  return useCallback(
    async (_state: GroupCommandState, input: Input): Promise<GroupCommandState> => {
      const state = await runCommand(send(input), ORG_STRUCTURE_VIOLATIONS)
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

function optionalYear(formData: FormData) {
  const year = optional(formData, "organisationYear")
  return year === undefined ? undefined : Number(year)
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

export const sendFillPosition = (formData: FormData) =>
  fillPosition({
    client,
    body: {
      userId: text(formData, "userId"),
      positionCode: text(formData, "positionCode") as PositionCode,
      contextGroupId: optional(formData, "contextGroupId"),
      organisationYear: optionalYear(formData),
      replaces: optional(formData, "replaces"),
      startDate: text(formData, "startDate"),
      lastDay: optional(formData, "lastDay")
    }
  })

/** Without a last day, removes a holder who has not begun before today. */
export const sendVacatePosition = (formData: FormData) =>
  endAppointment({
    client,
    path: { appointmentId: text(formData, "appointmentId") },
    body: { lastDay: optional(formData, "lastDay") }
  })

export const sendAddMembers = (formData: FormData) =>
  addOrganisationGroupMembers({
    client,
    body: {
      groupId: optional(formData, "groupId"),
      type: optional(formData, "type") as GroupType | undefined,
      organisationYear: optionalYear(formData),
      userIds: formData.getAll("userIds").map(String),
      voiceFamily: optional(formData, "voiceFamily") as VoiceFamily | undefined,
      startDate: text(formData, "startDate"),
      lastDay: optional(formData, "lastDay")
    }
  })

/** Without a last day, removes someone who has not begun before today. */
export const sendRemoveMember = (formData: FormData) =>
  removeGroupMember({
    client,
    path: { membershipId: text(formData, "membershipId") },
    body: { lastDay: optional(formData, "lastDay") }
  })

export const sendCreateOtherGroup = (formData: FormData) =>
  createOtherGroup({ client, body: { name: text(formData, "name") } })

export const sendRenameGroup = (formData: FormData) =>
  renameGroup({ client, path: { groupId: text(formData, "groupId") }, body: { name: text(formData, "name") } })

export const sendArchiveGroup = (formData: FormData) =>
  archiveGroup({ client, path: { groupId: text(formData, "groupId") } })

export const sendCreateGigGroup = (formData: FormData) =>
  createGigGroup({ client, body: { name: text(formData, "name") } })

export const sendRefillGigGroup = ({ groupId, ...body }: GigGroupRefill & { groupId: string }) =>
  refillGigGroup({ client, path: { groupId }, body })

function membershipBody(formData: FormData) {
  return {
    startDate: text(formData, "startDate"),
    lastDay: optional(formData, "lastDay"),
    voice: optional(formData, "voice") as VoiceDivision | undefined,
    voiceFamily: optional(formData, "voiceFamily") as VoiceFamily | undefined
  }
}

export const sendRecordMembership = (formData: FormData) =>
  recordMembership({
    client,
    path: { groupId: text(formData, "groupId") },
    body: { userId: text(formData, "userId"), ...membershipBody(formData) }
  })

export const sendCorrectMembership = (formData: FormData) =>
  correctMembership({
    client,
    path: { membershipId: text(formData, "membershipId") },
    body: { groupId: text(formData, "groupId"), ...membershipBody(formData) }
  })

function tenureBody(formData: FormData) {
  return {
    userId: text(formData, "userId"),
    positionCode: text(formData, "positionCode") as PositionCode,
    contextGroupId: text(formData, "contextGroupId"),
    organisationYear: optionalYear(formData),
    startDate: text(formData, "startDate"),
    lastDay: optional(formData, "lastDay")
  }
}

export const sendRecordTenure = (formData: FormData) => recordAppointment({ client, body: tenureBody(formData) })

export const sendCorrectTenure = (formData: FormData) =>
  correctAppointment({
    client,
    path: { appointmentId: text(formData, "appointmentId") },
    body: tenureBody(formData)
  })
