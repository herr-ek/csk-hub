import type { EventFormValues } from "@csk-hub/shared/features/events/form-values"
import { formText, formValue } from "@/core/api-client/form"

export const EMPTY_EVENT_FORM: Omit<EventFormValues, "type" | "participationMode"> = {
  title: "",
  description: null,
  allDay: false,
  startsAt: "",
  endsAt: "",
  firstDay: "",
  lastDay: "",
  callTime: "",
  respondBy: "",
  locationId: "",
  locationText: "",
  organiserGroupId: "",
  leaderUserId: "",
  responsibleUserId: "",
  contactName: "",
  contactDetails: "",
  costInfo: "",
  targets: [],
  details: []
}

// The Target and Event detail rows travel as `target.<row>.<field>` and `detail.<row>.<field>`, in
// form order. Rules the API enforces, such as a blank title or an end before the start, are left
// to it, so its violation can name the field.

export function rows(formData: FormData, prefix: string) {
  const found = new Map<string, Record<string, string>>()
  for (const [name, raw] of formData.entries()) {
    const match = new RegExp(`^${prefix}\\.([\\w-]+)\\.(\\w+)$`).exec(name)
    if (!match || typeof raw !== "string") continue
    const [, row, field] = match as unknown as [string, string, string]
    found.set(row, { ...found.get(row), [field]: raw })
  }
  return [...found.values()]
}

/** The description travels as the editor's JSON; the API decides what of the document to keep. */
function description(formData: FormData): unknown {
  const json = formValue(formData, "description")
  if (!json) return null
  try {
    return JSON.parse(json)
  } catch {
    return json
  }
}

/** The submitted Event form as the body of the create and update requests. Blank fields are left out. */
export function readEventForm(formData: FormData) {
  const allDay = formData.get("allDay") === "true"
  return {
    type: formValue(formData, "type"),
    title: formText(formData, "title"),
    description: description(formData),
    schedule: allDay
      ? { allDay, firstDay: formValue(formData, "firstDay"), lastDay: formValue(formData, "lastDay") }
      : { allDay, startsAt: formValue(formData, "startsAt"), endsAt: formValue(formData, "endsAt") },
    callTime: formValue(formData, "callTime"),
    respondBy: formValue(formData, "respondBy"),
    participationMode: formValue(formData, "participationMode"),
    locationId: formValue(formData, "locationId"),
    locationText: formValue(formData, "locationText"),
    organiserGroupId: formValue(formData, "organiserGroupId"),
    rehearsal: { leaderUserId: formValue(formData, "leaderUserId") },
    gig: {
      responsibleUserId: formValue(formData, "responsibleUserId"),
      contactName: formValue(formData, "contactName"),
      contactDetails: formValue(formData, "contactDetails")
    },
    social: { costInfo: formValue(formData, "costInfo") },
    targets: rows(formData, "target").map((row) => ({
      groupId: row.groupId || undefined,
      voiceFamily: row.voiceFamily || undefined
    })),
    details: rows(formData, "detail").map((row) => ({ label: row.label ?? "", value: row.value ?? "" }))
  }
}

export type EventFormBody = ReturnType<typeof readEventForm>
