import type { EventStatus } from "@csk-hub/shared/features/events/model"
import { eventManagementPath } from "@csk-hub/shared/features/events/ui/command-state"
import { useQueryClient } from "@tanstack/react-query"
import { useOptimistic, useTransition } from "react"
import { browserApiClient as client } from "@/core/api-client/browser"
import { sendCommand } from "@/core/api-client/command"
import { setEventLocation } from "@/core/api-client/generated"
import { useTranslations } from "@/core/i18n/translations"
import { Link } from "@/core/navigation/Routing"
import { Button, buttonVariants } from "@/shared/ui/base/button"
import { Card } from "@/shared/ui/base/card"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/base/select"
import { toast } from "@/shared/ui/base/toast"
import { cn } from "@/shared/utils"
import { eventsQueryKey } from "../../queries"
import { EVENT_COMMAND } from "../commands"
import { EventCommandDialog } from "../EventCommandDialog"
import { useEventErrorMessage } from "../errors"
import { useChangeEventStatus, useDeleteEvent, usePublishRehearsalDrafts } from "../event-commands"
import { StatusBadge } from "../StatusBadge"

type Row = {
  id: string
  title: string
  status: EventStatus
  when: string
  startsAt: Date
  locationId: string | null
  locationText: string | null
  choirName: string
  seriesName: string
}
type Location = { id: string; name: string; active: boolean }

export function ScheduledRehearsals({
  rehearsals,
  locations,
  when
}: {
  rehearsals: Row[]
  locations: Location[]
  when: "upcoming" | "past"
}) {
  const t = useTranslations("Events.schedule")
  const publish = usePublishRehearsalDrafts()
  const drafts = rehearsals.filter(({ status }) => status === "Draft")

  if (rehearsals.length === 0) {
    return <p className="text-sm text-muted-foreground">{t(when === "past" ? "list.noPast" : "list.noUpcoming")}</p>
  }

  return (
    <div className="flex flex-col gap-3">
      {drafts.length > 0 ? (
        <div>
          <EventCommandDialog
            trigger={<Button type="button">{t("publish.button", { count: drafts.length })}</Button>}
            title={t("publish.title")}
            description={t("publish.explanation", { count: drafts.length })}
            action={publish}
            submitLabel={t("publish.button", { count: drafts.length })}
            successMessage={t("publish.done")}
          >
            {drafts.map(({ id }) => (
              <input key={id} type="hidden" name="eventId" value={id} />
            ))}
          </EventCommandDialog>
        </div>
      ) : null}
      <Card className="gap-0 divide-y py-0">
        {rehearsals.map((row) => (
          <RehearsalRow key={row.id} row={row} locations={locations} />
        ))}
      </Card>
    </div>
  )
}

function RehearsalRow({ row, locations }: { row: Row; locations: Location[] }) {
  const t = useTranslations("Events.schedule.list")
  const lifecycle = useTranslations("Events.lifecycle")
  const errorMessage = useEventErrorMessage()
  const queryClient = useQueryClient()
  const changeStatus = useChangeEventStatus()
  // Stays on the schedule, unlike the Event page's delete.
  const deleteRehearsal = useDeleteEvent()
  const [pending, startTransition] = useTransition()
  const [locationId, setLocationId] = useOptimistic(row.locationId ?? "")
  // Archived Locations are offered only to the Rehearsal that already has one.
  const options = [
    { value: "", label: t("noLocation") },
    ...locations
      .filter(({ id, active }) => active || id === row.locationId)
      .map(({ id, name }) => ({ value: id, label: name }))
  ]
  const cancelled = row.status === "Cancelled"

  const changeLocation = (next: string) => {
    startTransition(async () => {
      setLocationId(next)
      const { state } = await sendCommand(
        setEventLocation({ client, path: { eventId: row.id }, body: { locationId: next || null } }),
        EVENT_COMMAND
      )
      if (state.status === "success") {
        // Refreshed inside the transition, so the optimistic choice holds until the saved one arrives.
        await queryClient.invalidateQueries({ queryKey: eventsQueryKey })
        toast.add({ type: "success", title: t("locationSaved") })
      } else if (state.status === "error") toast.add({ type: "error", title: errorMessage(state.error) })
    })
  }

  return (
    <div className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 flex-col gap-1">
        <time dateTime={row.startsAt.toISOString()} className="text-sm text-muted-foreground">
          {row.when}
        </time>
        <div className="flex flex-wrap items-center gap-2">
          <span className={cn("font-medium", cancelled && "text-muted-foreground line-through")}>{row.title}</span>
          <StatusBadge status={row.status} />
        </div>
        <span className="text-sm text-muted-foreground">
          {t("choirAndSeries", { choir: row.choirName, series: row.seriesName })}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex w-full flex-col gap-1 sm:w-48">
          <Select items={options} value={locationId} onValueChange={(next) => changeLocation(next ?? "")}>
            <SelectTrigger aria-label={t("location", { title: row.title })} aria-busy={pending} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {options.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {row.locationText ? <span className="text-xs text-muted-foreground">{row.locationText}</span> : null}
        </div>
        <Link href={eventManagementPath(row.id)} className={buttonVariants({ variant: "outline", size: "sm" })}>
          {t("edit")}
        </Link>
        {row.status === "Published" ? (
          <EventCommandDialog
            trigger={
              <Button type="button" variant="ghost" size="sm">
                {lifecycle("cancel")}
              </Button>
            }
            title={lifecycle("cancelTitle", { title: row.title })}
            description={lifecycle("cancelExplanation")}
            action={changeStatus}
            submitLabel={lifecycle("cancel")}
            successMessage={lifecycle("cancelDone")}
            destructive
          >
            <input type="hidden" name="eventId" value={row.id} />
            <input type="hidden" name="status" value="Cancelled" />
          </EventCommandDialog>
        ) : null}
        {row.status === "Draft" ? (
          <EventCommandDialog
            trigger={
              <Button type="button" variant="ghost" size="sm" className="text-destructive">
                {lifecycle("delete")}
              </Button>
            }
            title={lifecycle("deleteTitle", { title: row.title })}
            description={
              <>
                <span className="block">{lifecycle("deleteExplanation")}</span>
                {/* A Draft takes no Responses or Registrations, so nothing is recorded for it. */}
                <span className="mt-2 block font-medium">{lifecycle("deleteNothingRecorded")}</span>
              </>
            }
            action={deleteRehearsal}
            submitLabel={lifecycle("delete")}
            successMessage={lifecycle("deleteDone")}
            destructive
          >
            <input type="hidden" name="eventId" value={row.id} />
          </EventCommandDialog>
        ) : null}
      </div>
    </div>
  )
}
