import {
  archiveAbsenceReason,
  archiveLocation,
  changeEventStatus,
  createAbsenceReason,
  createEvent,
  createLocation,
  createRehearsalSeries,
  deleteEvent,
  type EventForm as EventFormBody,
  previewRehearsalSeries,
  publishRehearsalDrafts,
  type RehearsalSeriesInput,
  type RehearsalSeriesPreview,
  type RehearsalSeriesPreviewInput,
  renameAbsenceReason,
  respondToEvent,
  setEventLocation,
  updateEvent,
  updateLocation
} from "@csk-hub/api-client"
import { EVENT_VIOLATIONS, type EventStatus, type RsvpAnswer } from "@csk-hub/shared/features/events/model"
import { mutationOptions } from "@tanstack/react-query"
import { command } from "@/core/api-client/command"
import { formText, formValue, formValues } from "@/core/api-client/form"
import type { ApiResult } from "@/core/api-client/result"
import type { CommandError } from "@/shared/forms/command-state"
import { eventsQueryKey } from "./queries"
import type { EventCommandError } from "./ui/command-state"
import { readEventForm } from "./ui/editor/form-input"

/** The reason picker's value for the User's own words. */
export const OTHER_REASON = "other"

/**
 * Reports a write as Events forms show it: the Events rule the API named (its 409 code), and
 * `access-denied` for a refusal, besides the common failures.
 */
function eventCommand<T>(call: Promise<ApiResult<T>>) {
  return command(call, { kinds: EVENT_VIOLATIONS, denied: "access-denied" })
}

/**
 * A write that refreshes every Events read once it succeeded. The refresh is not awaited: the form
 * reports its success before the refreshed reads re-render the page, which may replace the very
 * dialog that ran the command.
 */
function eventMutation<Input, T>(send: (input: Input) => Promise<ApiResult<T>>) {
  return mutationOptions<T, CommandError<EventCommandError>, Input>({
    mutationFn: (input) => eventCommand(send(input)),
    onSuccess: (_data, _input, _context, { client }) => {
      void client.invalidateQueries({ queryKey: eventsQueryKey })
    }
  })
}

export const createEventMutation = eventMutation((formData: FormData) =>
  createEvent({ body: readEventForm(formData) as EventFormBody })
)

export function updateEventMutation(eventId: string) {
  return eventMutation((formData: FormData) =>
    updateEvent({ path: { eventId }, body: readEventForm(formData) as EventFormBody })
  )
}

export const changeEventStatusMutation = eventMutation((formData: FormData) =>
  changeEventStatus({
    path: { eventId: formText(formData, "eventId") },
    body: { status: formText(formData, "status") as EventStatus }
  })
)

export const deleteEventMutation = eventMutation((formData: FormData) =>
  deleteEvent({ path: { eventId: formText(formData, "eventId") } })
)

/** Publishes every Draft the dialog lists as an `eventId` field. */
export const publishRehearsalDraftsMutation = eventMutation((formData: FormData) =>
  publishRehearsalDrafts({ body: { eventIds: formValues(formData, "eventId") } })
)

/**
 * The signed-in User's Response from the answer buttons or the dialog. The picker holds a preset
 * reason's id, `OTHER_REASON` for the User's own words, or nothing.
 */
export const respondMutation = eventMutation((formData: FormData) => {
  const reason = formValue(formData, "reason")
  return respondToEvent({
    path: { eventId: formText(formData, "eventId") },
    body: {
      answer: formText(formData, "answer") as RsvpAnswer,
      comment: formValue(formData, "comment"),
      absenceReasonId: reason === OTHER_REASON ? undefined : reason,
      reasonText: reason === OTHER_REASON ? formValue(formData, "reasonText") : undefined
    }
  })
})

function locationBody(formData: FormData) {
  return {
    name: formText(formData, "name"),
    address: formValue(formData, "address"),
    mapUrl: formValue(formData, "mapUrl")
  }
}

export const createLocationMutation = eventMutation((formData: FormData) =>
  createLocation({ body: locationBody(formData) })
)

export const updateLocationMutation = eventMutation((formData: FormData) =>
  updateLocation({ path: { locationId: formText(formData, "locationId") }, body: locationBody(formData) })
)

export const archiveLocationMutation = eventMutation((formData: FormData) =>
  archiveLocation({ path: { locationId: formText(formData, "locationId") } })
)

export const createAbsenceReasonMutation = eventMutation((formData: FormData) =>
  createAbsenceReason({ body: { label: formText(formData, "label") } })
)

export const renameAbsenceReasonMutation = eventMutation((formData: FormData) =>
  renameAbsenceReason({
    path: { reasonId: formText(formData, "reasonId") },
    body: { label: formText(formData, "label") }
  })
)

export const archiveAbsenceReasonMutation = eventMutation((formData: FormData) =>
  archiveAbsenceReason({ path: { reasonId: formText(formData, "reasonId") } })
)

/** The dates a Rehearsal series would take, and which already hold an Event. Changes nothing. */
export const previewRehearsalSeriesMutation = mutationOptions<
  RehearsalSeriesPreview,
  CommandError<EventCommandError>,
  RehearsalSeriesPreviewInput
>({
  mutationFn: (body) => eventCommand(previewRehearsalSeries({ body }))
})

/** Succeeds once the Events reads have refreshed, so the schedule already lists the new Rehearsals. */
export const createRehearsalSeriesMutation = mutationOptions<
  unknown,
  CommandError<EventCommandError>,
  RehearsalSeriesInput
>({
  mutationFn: (body) => eventCommand(createRehearsalSeries({ body })),
  onSuccess: (_data, _body, _context, { client }) => client.invalidateQueries({ queryKey: eventsQueryKey })
})

/**
 * Sets a Rehearsal's Location. Succeeds once the Events reads have refreshed, so the row can show
 * the chosen Location until the saved one arrives.
 */
export const setEventLocationMutation = mutationOptions<
  unknown,
  CommandError<EventCommandError>,
  { eventId: string; locationId: string }
>({
  mutationFn: ({ eventId, locationId }) =>
    eventCommand(setEventLocation({ path: { eventId }, body: { locationId: locationId || null } })),
  onSuccess: (_data, _input, _context, { client }) => client.invalidateQueries({ queryKey: eventsQueryKey })
})
