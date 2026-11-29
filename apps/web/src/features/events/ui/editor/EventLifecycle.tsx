import { ROUTES } from "@csk-hub/shared/core/navigation/site"
import { type EventStatus, statusChangesFrom } from "@csk-hub/shared/features/events/model"
import { useTranslations } from "@/core/i18n/translations"
import { useAppRouter } from "@/core/navigation/Routing"
import { Button } from "@/shared/ui/base/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/base/card"
import type { EventEditor } from "../../queries"
import { EventCommandDialog } from "../EventCommandDialog"
import { useChangeEventStatus, useDeleteEvent } from "../event-commands"

const STATUS_CHANGE: Record<EventStatus, Partial<Record<EventStatus, "publish" | "cancel" | "reinstate">>> = {
  Draft: { Published: "publish" },
  Published: { Cancelled: "cancel" },
  Cancelled: { Published: "reinstate" }
}

export function EventLifecycle({
  eventId,
  title,
  status,
  impact
}: {
  eventId: string
  title: string
  status: EventStatus
  impact: EventEditor["impact"]
}) {
  const t = useTranslations("Events.lifecycle")
  const router = useAppRouter()
  const changeStatus = useChangeEventStatus()
  // Leaves the deleted Event's page for the list.
  const deleteEvent = useDeleteEvent(() => router.push(ROUTES.eventsManage))
  const recorded = impact.responses + impact.registrations + impact.attendance

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
        <CardDescription>{t(`${status}Description`)}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap gap-2">
        {statusChangesFrom(status).map((next) => {
          const change = STATUS_CHANGE[status][next]
          if (!change) return null
          return (
            <EventCommandDialog
              key={next}
              trigger={
                <Button type="button" variant={change === "cancel" ? "outline" : "default"}>
                  {t(change)}
                </Button>
              }
              title={t(`${change}Title`, { title })}
              description={t(`${change}Explanation`)}
              action={changeStatus}
              submitLabel={t(change)}
              successMessage={t(`${change}Done`)}
              destructive={change === "cancel"}
            >
              <input type="hidden" name="eventId" value={eventId} />
              <input type="hidden" name="status" value={next} />
            </EventCommandDialog>
          )
        })}
        <EventCommandDialog
          trigger={
            <Button type="button" variant="ghost" className="text-destructive">
              {t("delete")}
            </Button>
          }
          title={t("deleteTitle", { title })}
          description={
            <>
              <span className="block">{t("deleteExplanation")}</span>
              <span className="mt-2 block font-medium">
                {recorded > 0 ? t("deleteRemoves", { ...impact }) : t("deleteNothingRecorded")}
              </span>
            </>
          }
          action={deleteEvent}
          submitLabel={t("delete")}
          successMessage={t("deleteDone")}
          destructive
        >
          <input type="hidden" name="eventId" value={eventId} />
        </EventCommandDialog>
      </CardContent>
    </Card>
  )
}
