import type { EventStatus } from "@csk-hub/shared/features/events/model"
import { browserApiClient as client } from "@/core/api-client/browser"
import { formText, formValue, formValues } from "@/core/api-client/form"
import {
  archiveAbsenceReason,
  archiveLocation,
  changeEventStatus,
  createAbsenceReason,
  createLocation,
  deleteEvent,
  publishRehearsalDrafts,
  renameAbsenceReason,
  updateLocation
} from "@/core/api-client/generated"
import { useEventAction } from "./commands"

// The command dialogs' actions. Each reads the dialog's hidden fields, sends one request, and
// refreshes every Events read once it succeeded.

export function useChangeEventStatus() {
  return useEventAction((formData) =>
    changeEventStatus({
      client,
      path: { eventId: formText(formData, "eventId") },
      body: { status: formText(formData, "status") as EventStatus }
    })
  )
}

/** `then` runs once the Event is gone, such as leaving its page. */
export function useDeleteEvent(then?: () => void) {
  return useEventAction((formData) => deleteEvent({ client, path: { eventId: formText(formData, "eventId") } }), then)
}

/** Publishes every Draft the dialog lists as an `eventId` field. */
export function usePublishRehearsalDrafts() {
  return useEventAction((formData) =>
    publishRehearsalDrafts({ client, body: { eventIds: formValues(formData, "eventId") } })
  )
}

function locationBody(formData: FormData) {
  return {
    name: formText(formData, "name"),
    address: formValue(formData, "address"),
    mapUrl: formValue(formData, "mapUrl")
  }
}

export function useCreateLocation() {
  return useEventAction((formData) => createLocation({ client, body: locationBody(formData) }))
}

export function useUpdateLocation() {
  return useEventAction((formData) =>
    updateLocation({ client, path: { locationId: formText(formData, "locationId") }, body: locationBody(formData) })
  )
}

export function useArchiveLocation() {
  return useEventAction((formData) =>
    archiveLocation({ client, path: { locationId: formText(formData, "locationId") } })
  )
}

export function useCreateAbsenceReason() {
  return useEventAction((formData) => createAbsenceReason({ client, body: { label: formText(formData, "label") } }))
}

export function useRenameAbsenceReason() {
  return useEventAction((formData) =>
    renameAbsenceReason({
      client,
      path: { reasonId: formText(formData, "reasonId") },
      body: { label: formText(formData, "label") }
    })
  )
}

export function useArchiveAbsenceReason() {
  return useEventAction((formData) =>
    archiveAbsenceReason({ client, path: { reasonId: formText(formData, "reasonId") } })
  )
}
