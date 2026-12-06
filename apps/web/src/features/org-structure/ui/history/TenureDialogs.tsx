import type { TenureCorrection, TenureRecord } from "@csk-hub/api-client"
import {
  organisationYearPeriod,
  POSITION_DEFINITIONS,
  type PositionCode,
  positionCodeKey,
  shiftDate
} from "@csk-hub/shared/core/org-structure"
import type { GroupHistory } from "@csk-hub/shared/features/org-structure/model"
import { yearLabel } from "@csk-hub/shared/features/org-structure/roster"
import { useSelector } from "@tanstack/react-form"
import { useRef } from "react"
import { useTranslations } from "@/core/i18n/translations"
import { SelectField } from "@/shared/forms/fields"
import { withFieldGroup, withForm } from "@/shared/forms/form"
import { Button } from "@/shared/ui/base/button"
import { useGroupLabel } from "../../group-label"
import { correctTenureMutation, recordTenureMutation } from "../../mutations"
import { GroupCommandDialog } from "../group-command-dialog"
import { usePeople } from "../PeopleContext"
import { PersonPicker } from "../PersonPicker"

type Tenure = GroupHistory["appointments"][number]

function isAnnual(code: PositionCode) {
  return POSITION_DEFINITIONS[code].endPolicy === "annual"
}

/** A tenure's dates: as recorded, or else its year's first and last days. */
function datesFor(year: number | undefined, tenure?: Tenure) {
  const bounds = year === undefined ? null : organisationYearPeriod(year)
  const lastDay = bounds ? shiftDate(bounds.endDate, -1) : undefined
  return {
    startDate: tenure?.startDate ?? bounds?.startDate ?? "",
    lastDay: (tenure?.endDate ? shiftDate(tenure.endDate, -1) : lastDay) ?? ""
  }
}

export function RecordTenureDialog({ history }: { history: GroupHistory }) {
  const t = useTranslations("OrgAdmin.history")
  const { group, positionCodes, years } = history
  const code = positionCodes[0] as PositionCode
  const year = isAnnual(code) ? (group.organisationYear ?? years[0]) : undefined
  const values: TenureRecord = {
    userId: "",
    positionCode: code,
    contextGroupId: group.id,
    organisationYear: year,
    ...datesFor(year)
  }
  return (
    <GroupCommandDialog
      trigger={
        <Button type="button" variant="outline" size="sm">
          {t("recordHolder")}
        </Button>
      }
      title={t("recordHolder")}
      description={t("recordDescription")}
      defaultValues={values}
      mutation={recordTenureMutation}
      submitLabel={t("record")}
    >
      {(form) => <RecordFields form={form} history={history} />}
    </GroupCommandDialog>
  )
}

/** Only an annual Position is held in a year; a new year starts the dates over. */
const RecordFields = withForm({
  defaultValues: {} as TenureRecord,
  props: {} as { history: GroupHistory },
  render: function Render({ form, history }) {
    const t = useTranslations("OrgAdmin.history")
    const { people } = usePeople()
    const { group, positionCodes, years } = history
    // The year last picked, for when an annual Position is picked again.
    const picked = useRef(group.organisationYear ?? years[0])
    const code = useSelector(form.store, (state) => state.values.positionCode)
    const year = useSelector(form.store, (state) => state.values.organisationYear)
    const changeYear = (next: number | undefined) => {
      if (next === form.getFieldValue("organisationYear")) return
      form.setFieldValue("organisationYear", next)
      const dates = datesFor(next)
      form.setFieldValue("startDate", dates.startDate)
      form.setFieldValue("lastDay", dates.lastDay)
    }
    return (
      <>
        <form.Field
          name="positionCode"
          listeners={{ onChange: ({ value }) => changeYear(isAnnual(value) ? picked.current : undefined) }}
        >
          {(field) => <PositionField codes={positionCodes} value={field.state.value} onChange={field.handleChange} />}
        </form.Field>
        {isAnnual(code) && group.organisationYear === null ? (
          <YearField
            years={years}
            value={year}
            onChange={(next) => {
              picked.current = next
              changeYear(next)
            }}
          />
        ) : null}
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
        <DateFields form={form} fields={DATES} year={year} />
      </>
    )
  }
})

type Correction = { appointmentId: string } & TenureCorrection

export function CorrectTenureDialog({ history, tenure }: { history: GroupHistory; tenure: Tenure }) {
  const t = useTranslations("OrgAdmin.history")
  const year = tenure.organisationYear ?? undefined
  const values: Correction = {
    appointmentId: tenure.id,
    userId: tenure.userId,
    positionCode: tenure.positionCode,
    contextGroupId: history.group.id,
    organisationYear: year,
    ...datesFor(year, tenure)
  }
  return (
    <GroupCommandDialog
      trigger={
        <Button type="button" variant="ghost" size="sm" aria-label={t("correctFor", { name: tenure.name })}>
          {t("correct")}
        </Button>
      }
      title={t("correctFor", { name: tenure.name })}
      description={t("correctDescription")}
      defaultValues={values}
      mutation={correctTenureMutation}
      submitLabel={t("save")}
    >
      {(form) => <CorrectionFields form={form} history={history} tenure={tenure} />}
    </GroupCommandDialog>
  )
}

/** The dates first, since they are what is usually wrong; the rest of the record is tucked away below. */
const CorrectionFields = withForm({
  defaultValues: {} as Correction,
  props: {} as { history: GroupHistory; tenure: Tenure },
  render: function Render({ form, history, tenure }) {
    const t = useTranslations("OrgAdmin.history")
    const { people } = usePeople()
    const groupLabel = useGroupLabel()
    const { group, contexts, years } = history
    const annual = isAnnual(tenure.positionCode)
    const annualGroup = group.organisationYear !== null
    const codes = history.positionCodes.filter((code) => isAnnual(code) === annual)
    const year = useSelector(form.store, (state) => state.values.organisationYear)
    // Another year starts the dates over; the tenure's own year brings its recorded dates back.
    const changeYear = (next: number | undefined) => {
      if (next === form.getFieldValue("organisationYear")) return
      form.setFieldValue("organisationYear", next)
      const dates = datesFor(next, next === (tenure.organisationYear ?? undefined) ? tenure : undefined)
      form.setFieldValue("startDate", dates.startDate)
      form.setFieldValue("lastDay", dates.lastDay)
    }

    return (
      <>
        <DateFields form={form} fields={DATES} year={year} />
        <details className="rounded-2xl border px-4 py-3 text-sm">
          <summary className="cursor-pointer text-muted-foreground">{t("somethingElse")}</summary>
          <div className="mt-4 flex flex-col gap-4">
            {codes.length > 1 ? (
              <form.Field name="positionCode">
                {(field) => <PositionField codes={codes} value={field.state.value} onChange={field.handleChange} />}
              </form.Field>
            ) : null}
            {annualGroup ? (
              <form.AppField
                name="contextGroupId"
                listeners={{
                  onChange: ({ value }) =>
                    changeYear(contexts.find((context) => context.id === value)?.organisationYear ?? year)
                }}
              >
                {(field) => (
                  <field.SelectField
                    label={t("year")}
                    options={contexts.flatMap(({ id, organisationYear }) =>
                      organisationYear === null ? [] : [{ value: id, label: yearLabel(organisationYear) }]
                    )}
                  />
                )}
              </form.AppField>
            ) : contexts.length > 1 ? (
              <form.AppField name="contextGroupId">
                {(field) => (
                  <field.SelectField
                    label={t("heldIn")}
                    options={contexts.map(({ id, label }) => ({ value: id, label: groupLabel(label) }))}
                  />
                )}
              </form.AppField>
            ) : null}
            {annual && !annualGroup ? (
              <YearField
                years={year === undefined || years.includes(year) ? years : [year, ...years]}
                value={year}
                onChange={changeYear}
              />
            ) : null}
            <form.Field name="userId">
              {(field) => (
                <PersonPicker
                  label={t("otherPerson", { name: tenure.name })}
                  people={people.filter(({ id }) => id !== tenure.userId)}
                  value={field.state.value === tenure.userId ? [] : [field.state.value]}
                  onValueChange={([userId]) => field.handleChange(userId ?? tenure.userId)}
                  optional
                />
              )}
            </form.Field>
          </div>
        </details>
      </>
    )
  }
})
function PositionField({
  codes,
  value,
  onChange
}: {
  codes: PositionCode[]
  value: PositionCode
  onChange: (code: PositionCode) => void
}) {
  const t = useTranslations("OrgAdmin.history")
  const labels = useTranslations("Groups.positionLabels")
  return (
    <SelectField
      label={t("position")}
      value={value}
      onValueChange={(code) => onChange(code as PositionCode)}
      required
      options={codes.map((code) => ({ value: code, label: labels(positionCodeKey(code)) }))}
    />
  )
}

function YearField({
  years,
  value,
  onChange
}: {
  years: number[]
  value: number | undefined
  onChange: (year: number) => void
}) {
  const t = useTranslations("OrgAdmin.history")
  return (
    <SelectField
      label={t("year")}
      value={String(value ?? "")}
      onValueChange={(year) => onChange(Number(year))}
      required
      options={years.map((year) => ({ value: String(year), label: yearLabel(year) }))}
    />
  )
}

const DATES = { startDate: "startDate", lastDay: "lastDay" } as const

/** A tenure's dates, kept within its year when it has one. */
const DateFields = withFieldGroup({
  defaultValues: {} as { startDate: string; lastDay?: string },
  props: {} as { year?: number },
  render: function Render({ group, year }) {
    const t = useTranslations("OrgAdmin.history")
    const bounds = year === undefined ? null : organisationYearPeriod(year)
    const lastDay = bounds ? shiftDate(bounds.endDate, -1) : undefined
    return (
      <div className="grid gap-4 sm:grid-cols-2">
        <group.AppField name="startDate">
          {(field) => <field.DateField label={t("firstDay")} min={bounds?.startDate} max={lastDay} required />}
        </group.AppField>
        <group.AppField name="lastDay">
          {(field) => (
            <field.DateField
              label={t("lastDay")}
              description={bounds ? undefined : t("lastDayHelp")}
              min={bounds?.startDate}
              max={lastDay}
              required={bounds !== null}
            />
          )}
        </group.AppField>
      </div>
    )
  }
})
