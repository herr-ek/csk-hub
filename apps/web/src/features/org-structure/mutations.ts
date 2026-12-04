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
} from "@csk-hub/api-client"
import { type GroupType, ORG_STRUCTURE_VIOLATIONS, type PositionCode } from "@csk-hub/shared/core/org-structure"
import type { VoiceDivision, VoiceFamily } from "@csk-hub/shared/features/voice/model"
import { mutationOptions } from "@tanstack/react-query"
import { command } from "@/core/api-client/command"
import { formFlag, formText, formValue, formValues } from "@/core/api-client/form"
import type { ApiResult } from "@/core/api-client/result"
import { membersQueryKey } from "@/features/members/queries"
import type { CommandError } from "@/shared/forms/command-state"
import { organisationQueryKey } from "./queries"
import type { GroupCommandError } from "./ui/command-state"

/**
 * A write that sends its input, a dialog's form unless it says otherwise, through the API and
 * reports it as the dialogs show it. After a change, every organisation read and the member
 * profiles, which show placements, refresh. The refresh is not awaited: the dialog reports its
 * success before the refreshed reads re-render the page, which may replace the dialog itself.
 */
function organisationMutation<Input = FormData>(send: (input: Input) => Promise<ApiResult<unknown>>) {
  return mutationOptions<unknown, CommandError<GroupCommandError>, Input>({
    mutationFn: (input) => command(send(input), { kinds: ORG_STRUCTURE_VIOLATIONS }),
    onSuccess: (_data, _input, _context, { client }) => {
      void client.invalidateQueries({ queryKey: organisationQueryKey })
      void client.invalidateQueries({ queryKey: membersQueryKey })
    }
  })
}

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

function sendPlaceSinger(formData: FormData) {
  return placeSinger({
    path: { choirId: text(formData, "choirId") },
    body: {
      userId: text(formData, "userId"),
      voice: text(formData, "voice") as VoiceDivision,
      startDate: text(formData, "startDate")
    }
  })
}

export const placeSingerMutation = organisationMutation(sendPlaceSinger)

function sendChangeVoice(formData: FormData) {
  return changeSingerVoice({
    path: { choirId: text(formData, "choirId"), userId: text(formData, "userId") },
    body: {
      voice: text(formData, "voice") as VoiceDivision,
      startDate: text(formData, "startDate"),
      endAppointments: endsAppointments(formData)
    }
  })
}

export const changeVoiceMutation = organisationMutation(sendChangeVoice)

function sendLeaveChoir(formData: FormData) {
  return leaveChoir({
    path: { choirId: text(formData, "choirId"), userId: text(formData, "userId") },
    body: { lastDay: text(formData, "lastDay"), endAppointments: endsAppointments(formData) }
  })
}

export const leaveChoirMutation = organisationMutation(sendLeaveChoir)

function sendFillPosition(formData: FormData) {
  return fillPosition({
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

export const fillPositionMutation = organisationMutation(sendFillPosition)

/** Without a last day, removes a holder who has not begun before today. */
function sendVacatePosition(formData: FormData) {
  return endAppointment({
    path: { appointmentId: text(formData, "appointmentId") },
    body: { lastDay: optional(formData, "lastDay") }
  })
}

export const vacatePositionMutation = organisationMutation(sendVacatePosition)

function sendAddMembers(formData: FormData) {
  return addOrganisationGroupMembers({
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

export const addMembersMutation = organisationMutation(sendAddMembers)

/** Without a last day, removes someone who has not begun before today. */
function sendRemoveMember(formData: FormData) {
  return removeGroupMember({
    path: { membershipId: text(formData, "membershipId") },
    body: { lastDay: optional(formData, "lastDay") }
  })
}

export const removeMemberMutation = organisationMutation(sendRemoveMember)

function sendCreateOtherGroup(formData: FormData) {
  return createOtherGroup({ body: { name: text(formData, "name") } })
}

export const createOtherGroupMutation = organisationMutation(sendCreateOtherGroup)

function sendRenameGroup(formData: FormData) {
  return renameGroup({ path: { groupId: text(formData, "groupId") }, body: { name: text(formData, "name") } })
}

export const renameGroupMutation = organisationMutation(sendRenameGroup)

function sendArchiveGroup(formData: FormData) {
  return archiveGroup({ path: { groupId: text(formData, "groupId") } })
}

export const archiveGroupMutation = organisationMutation(sendArchiveGroup)

function sendCreateGigGroup(formData: FormData) {
  return createGigGroup({ body: { name: text(formData, "name") } })
}

export const createGigGroupMutation = organisationMutation(sendCreateGigGroup)

function sendRefillGigGroup({ groupId, ...body }: GigGroupRefill & { groupId: string }) {
  return refillGigGroup({ path: { groupId }, body })
}

export const refillGigGroupMutation = organisationMutation(sendRefillGigGroup)

function membershipBody(formData: FormData) {
  return {
    startDate: text(formData, "startDate"),
    lastDay: optional(formData, "lastDay"),
    voice: optional(formData, "voice") as VoiceDivision | undefined,
    voiceFamily: optional(formData, "voiceFamily") as VoiceFamily | undefined
  }
}

function sendRecordMembership(formData: FormData) {
  return recordMembership({
    path: { groupId: text(formData, "groupId") },
    body: { userId: text(formData, "userId"), ...membershipBody(formData) }
  })
}

export const recordMembershipMutation = organisationMutation(sendRecordMembership)

function sendCorrectMembership(formData: FormData) {
  return correctMembership({
    path: { membershipId: text(formData, "membershipId") },
    body: { groupId: text(formData, "groupId"), ...membershipBody(formData) }
  })
}

export const correctMembershipMutation = organisationMutation(sendCorrectMembership)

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

function sendRecordTenure(formData: FormData) {
  return recordAppointment({ body: tenureBody(formData) })
}

export const recordTenureMutation = organisationMutation(sendRecordTenure)

function sendCorrectTenure(formData: FormData) {
  return correctAppointment({
    path: { appointmentId: text(formData, "appointmentId") },
    body: tenureBody(formData)
  })
}

export const correctTenureMutation = organisationMutation(sendCorrectTenure)
