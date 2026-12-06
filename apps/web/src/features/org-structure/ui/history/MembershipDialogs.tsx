import type { MembershipCorrection } from "@csk-hub/api-client"
import { GroupType, organisationYearPeriod, shiftDate } from "@csk-hub/shared/core/org-structure"
import type { GroupHistory } from "@csk-hub/shared/features/org-structure/model"
import { VOICE_DIVISIONS, VOICE_FAMILIES } from "@csk-hub/shared/features/voice/model"
import { useTranslations } from "@/core/i18n/translations"
import { withFieldGroup } from "@/shared/forms/form"
import { Button } from "@/shared/ui/base/button"
import { useGroupLabel } from "../../group-label"
import { correctMembershipMutation, recordMembershipMutation } from "../../mutations"
import { GroupCommandDialog } from "../group-command-dialog"
import { usePeople } from "../PeopleContext"
import { PersonPicker } from "../PersonPicker"

type Membership = GroupHistory["memberships"][number]

export function RecordMembershipDialog({ history }: { history: GroupHistory }) {
  const t = useTranslations("OrgAdmin.history")
  const { people } = usePeople()
  return (
    <GroupCommandDialog
      trigger={
        <Button type="button" variant="outline" size="sm">
          {t("recordMember")}
        </Button>
      }
      title={t("recordMember")}
      description={t("recordDescription")}
      defaultValues={{ userId: "", ...membershipDefaults(history) }}
      mutation={recordMembershipMutation}
      submitLabel={t("record")}
    >
      {(form) => (
        <>
          <form.Field name="userId">
            {(field) => (
              <PersonPicker
                label={t("person")}
                people={people}
                value={field.state.value ? [field.state.value] : []}
                onValueChange={([userId]) => field.handleChange(userId ?? "")}
              />
            )}
          </form.Field>
          <MembershipFields form={form} fields={MEMBERSHIP} history={history} />
        </>
      )}
    </GroupCommandDialog>
  )
}

export function CorrectMembershipDialog({ history, membership }: { history: GroupHistory; membership: Membership }) {
  const t = useTranslations("OrgAdmin.history")
  return (
    <GroupCommandDialog
      trigger={
        <Button type="button" variant="ghost" size="sm" aria-label={t("correctFor", { name: membership.name })}>
          {t("correct")}
        </Button>
      }
      title={t("correctFor", { name: membership.name })}
      description={t("correctDescription")}
      defaultValues={{ membershipId: membership.id, ...membershipDefaults(history, membership) }}
      mutation={correctMembershipMutation}
      submitLabel={t("save")}
    >
      {(form) => <MembershipFields form={form} fields={MEMBERSHIP} history={history} membership={membership} />}
    </GroupCommandDialog>
  )
}

type MembershipValues = Omit<MembershipCorrection, "lastDay"> & { lastDay: string }

function lastDayOf(history: GroupHistory) {
  const { organisationYear } = history.group
  return organisationYear === null ? undefined : shiftDate(organisationYearPeriod(organisationYear).endDate, -1)
}

/** A membership as recorded, or a new one's defaults: the voice the group sings, and its year's dates. */
function membershipDefaults(history: GroupHistory, membership?: Membership): MembershipValues {
  const { group, sectionVoice } = history
  const lastDay = lastDayOf(history)
  return {
    groupId: group.id,
    voice:
      group.type === GroupType.Section || group.type === GroupType.GigGroup
        ? (membership?.voice ?? VOICE_DIVISIONS.find((voice) => voice.startsWith(sectionVoice ?? "")))
        : undefined,
    voiceFamily:
      group.type === GroupType.RecruitmentCommittee ? (membership?.voiceFamily ?? VOICE_FAMILIES[0]) : undefined,
    startDate: membership?.startDate ?? "",
    lastDay: (membership?.endDate ? shiftDate(membership.endDate, -1) : lastDay) ?? ""
  }
}

const MEMBERSHIP = {
  groupId: "groupId",
  voice: "voice",
  voiceFamily: "voiceFamily",
  startDate: "startDate",
  lastDay: "lastDay"
} as const

const MembershipFields = withFieldGroup({
  defaultValues: {} as MembershipValues,
  props: {} as { history: GroupHistory; membership?: Membership },
  render: function Render({ group: fields, history, membership }) {
    const t = useTranslations("OrgAdmin.history")
    const groupLabel = useGroupLabel()
    const { group, placementSections } = history
    const bounds = group.organisationYear === null ? null : organisationYearPeriod(group.organisationYear)
    const lastDay = lastDayOf(history)
    const singsIn = placementSections
      .filter(({ active, id }) => active || id === group.id || membership?.endDate)
      .map(({ id, label }) => ({ value: id, label: groupLabel(label) }))
      .sort((a, b) => a.label.localeCompare(b.label, "sv"))
    return (
      <>
        {group.type === GroupType.Section ? (
          <fields.AppField name="groupId">
            {(field) => <field.SelectField label={t("section")} required options={singsIn} />}
          </fields.AppField>
        ) : null}
        {group.type === GroupType.Section || group.type === GroupType.GigGroup ? (
          <fields.AppField name="voice">
            {(field) => (
              <field.SelectField
                label={t("voice")}
                required
                options={VOICE_DIVISIONS.map((voice) => ({ value: voice, label: voice }))}
              />
            )}
          </fields.AppField>
        ) : null}
        {group.type === GroupType.RecruitmentCommittee ? (
          <fields.AppField name="voiceFamily">
            {(field) => (
              <field.SelectField
                label={t("voice")}
                required
                options={VOICE_FAMILIES.map((family) => ({ value: family, label: family }))}
              />
            )}
          </fields.AppField>
        ) : null}
        <div className="grid gap-4 sm:grid-cols-2">
          <fields.AppField name="startDate">
            {(field) => <field.DateField label={t("firstDay")} min={bounds?.startDate} max={lastDay} required />}
          </fields.AppField>
          <fields.AppField name="lastDay">
            {(field) => (
              <field.DateField
                label={t("lastDay")}
                description={bounds ? undefined : t("lastDayHelp")}
                min={bounds?.startDate}
                max={lastDay}
                required={bounds !== null}
              />
            )}
          </fields.AppField>
        </div>
      </>
    )
  }
})
