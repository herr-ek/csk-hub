import type { RichTextDocument } from "../rich-text/document"
import type { EventType, IsoDate, LocalDateTime, ParticipationMode } from "./model"

/** The Event form in its own terms: Stockholm wall-clock times and calendar dates. */
export type EventFormValues = {
  type: EventType
  title: string
  description: RichTextDocument | null
  allDay: boolean
  startsAt: LocalDateTime
  endsAt: LocalDateTime
  firstDay: IsoDate
  lastDay: IsoDate
  callTime: LocalDateTime
  respondBy: LocalDateTime
  participationMode: ParticipationMode
  locationId: string
  locationText: string
  organiserGroupId: string
  leaderUserId: string
  responsibleUserId: string
  contactName: string
  contactDetails: string
  costInfo: string
  targets: { groupId: string; voiceFamily: string }[]
  details: { label: string; value: string }[]
}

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

function value(formData: FormData, name: string) {
  const raw = formData.get(name)
  return typeof raw === "string" && raw.trim() !== "" ? raw : undefined
}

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
  const json = value(formData, "description")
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
    type: value(formData, "type"),
    title: String(formData.get("title") ?? ""),
    description: description(formData),
    schedule: allDay
      ? { allDay, firstDay: value(formData, "firstDay"), lastDay: value(formData, "lastDay") }
      : { allDay, startsAt: value(formData, "startsAt"), endsAt: value(formData, "endsAt") },
    callTime: value(formData, "callTime"),
    respondBy: value(formData, "respondBy"),
    participationMode: value(formData, "participationMode"),
    locationId: value(formData, "locationId"),
    locationText: value(formData, "locationText"),
    organiserGroupId: value(formData, "organiserGroupId"),
    rehearsal: { leaderUserId: value(formData, "leaderUserId") },
    gig: {
      responsibleUserId: value(formData, "responsibleUserId"),
      contactName: value(formData, "contactName"),
      contactDetails: value(formData, "contactDetails")
    },
    social: { costInfo: value(formData, "costInfo") },
    targets: rows(formData, "target").map((row) => ({
      groupId: row.groupId || undefined,
      voiceFamily: row.voiceFamily || undefined
    })),
    details: rows(formData, "detail").map((row) => ({ label: row.label ?? "", value: row.value ?? "" }))
  }
}

export type EventFormBody = ReturnType<typeof readEventForm>
