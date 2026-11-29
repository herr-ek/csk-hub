import { type GroupType, ORG_STRUCTURE_VIOLATIONS, type PositionCode } from "@csk-hub/shared/core/org-structure"
import type { VoiceDivision, VoiceFamily } from "@csk-hub/shared/features/voice/model"
import { browserApiClient as client } from "@/core/api-client/browser"
import { useCommandAction } from "@/core/api-client/command"
import { formFlag, formText, formValue, formValues } from "@/core/api-client/form"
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
  return useCommandAction(send, { kinds: ORG_STRUCTURE_VIOLATIONS, invalidate: ORGANISATION_READS })
}

const ORGANISATION_READS = [organisationQueryKey, membersQueryKey]

/** A field the command requires; a blank one travels empty, so the API refuses it as invalid. */
function text(formData: FormData, name: string) {
  return formText(formData, name).trim()
}

function optional(formData: FormData, name: string) {
  return formValue(formData, name)?.trim()
}

function optionalYear(formData: FormData) {
  const year = optional(formData, "organisationYear")
  return year === undefined ? undefined : Number(year)
}

/** Set only by a form that has told the Admin which Positions the change ends. */
function endsAppointments(formData: FormData) {
  return formFlag(formData, "endAppointments")
}

export function sendPlaceSinger(formData: FormData) {
  return placeSinger({
    client,
    path: { choirId: text(formData, "choirId") },
    body: {
      userId: text(formData, "userId"),
      voice: text(formData, "voice") as VoiceDivision,
      startDate: text(formData, "startDate")
    }
  })
}

export function sendChangeVoice(formData: FormData) {
  return changeSingerVoice({
    client,
    path: { choirId: text(formData, "choirId"), userId: text(formData, "userId") },
    body: {
      voice: text(formData, "voice") as VoiceDivision,
      startDate: text(formData, "startDate"),
      endAppointments: endsAppointments(formData)
    }
  })
}

export function sendLeaveChoir(formData: FormData) {
  return leaveChoir({
    client,
    path: { choirId: text(formData, "choirId"), userId: text(formData, "userId") },
    body: { lastDay: text(formData, "lastDay"), endAppointments: endsAppointments(formData) }
  })
}

export function sendFillPosition(formData: FormData) {
  return fillPosition({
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
}

/** Without a last day, removes a holder who has not begun before today. */
export function sendVacatePosition(formData: FormData) {
  return endAppointment({
    client,
    path: { appointmentId: text(formData, "appointmentId") },
    body: { lastDay: optional(formData, "lastDay") }
  })
}

export function sendAddMembers(formData: FormData) {
  return addOrganisationGroupMembers({
    client,
    body: {
      groupId: optional(formData, "groupId"),
      type: optional(formData, "type") as GroupType | undefined,
      organisationYear: optionalYear(formData),
      userIds: formValues(formData, "userIds"),
      voiceFamily: optional(formData, "voiceFamily") as VoiceFamily | undefined,
      startDate: text(formData, "startDate"),
      lastDay: optional(formData, "lastDay")
    }
  })
}

/** Without a last day, removes someone who has not begun before today. */
export function sendRemoveMember(formData: FormData) {
  return removeGroupMember({
    client,
    path: { membershipId: text(formData, "membershipId") },
    body: { lastDay: optional(formData, "lastDay") }
  })
}

export function sendCreateOtherGroup(formData: FormData) {
  return createOtherGroup({ client, body: { name: text(formData, "name") } })
}

export function sendRenameGroup(formData: FormData) {
  return renameGroup({ client, path: { groupId: text(formData, "groupId") }, body: { name: text(formData, "name") } })
}

export function sendArchiveGroup(formData: FormData) {
  return archiveGroup({ client, path: { groupId: text(formData, "groupId") } })
}

export function sendCreateGigGroup(formData: FormData) {
  return createGigGroup({ client, body: { name: text(formData, "name") } })
}

export function sendRefillGigGroup({ groupId, ...body }: GigGroupRefill & { groupId: string }) {
  return refillGigGroup({ client, path: { groupId }, body })
}

function membershipBody(formData: FormData) {
  return {
    startDate: text(formData, "startDate"),
    lastDay: optional(formData, "lastDay"),
    voice: optional(formData, "voice") as VoiceDivision | undefined,
    voiceFamily: optional(formData, "voiceFamily") as VoiceFamily | undefined
  }
}

export function sendRecordMembership(formData: FormData) {
  return recordMembership({
    client,
    path: { groupId: text(formData, "groupId") },
    body: { userId: text(formData, "userId"), ...membershipBody(formData) }
  })
}

export function sendCorrectMembership(formData: FormData) {
  return correctMembership({
    client,
    path: { membershipId: text(formData, "membershipId") },
    body: { groupId: text(formData, "groupId"), ...membershipBody(formData) }
  })
}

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

export function sendRecordTenure(formData: FormData) {
  return recordAppointment({ client, body: tenureBody(formData) })
}

export function sendCorrectTenure(formData: FormData) {
  return correctAppointment({
    client,
    path: { appointmentId: text(formData, "appointmentId") },
    body: tenureBody(formData)
  })
}
