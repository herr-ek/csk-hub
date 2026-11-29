import { ROUTES } from "@csk-hub/shared/core/navigation/site"
import { EMPTY_EVENT_FORM, readEventForm } from "@csk-hub/shared/features/events/form-input"
import { DEFAULT_PARTICIPATION_MODE, EVENT_TYPES, type EventType } from "@csk-hub/shared/features/events/model"
import { eventManagementPath } from "@csk-hub/shared/features/events/ui/command-state"
import { useSuspenseQuery } from "@tanstack/react-query"
import { browserApiClient as client } from "@/core/api-client/browser"
import { createEvent, type EventForm as EventFormBody } from "@/core/api-client/generated"
import { useTranslations } from "@/core/i18n/translations"
import { PageBreadcrumb } from "@/core/navigation/PageBreadcrumb"
import { usePageTitle } from "@/core/navigation/page-title"
import { useAppRouter } from "@/core/navigation/Routing"
import { Skeleton } from "@/shared/ui/base/skeleton"
import { eventFormOptionsQuery } from "../../queries"
import { useEventAction } from "../commands"
import { EventForm } from "./EventForm"

const FIRST_TYPE = EVENT_TYPES[0] as EventType

/** The page a new Event is written on; it opens the Event's own page once created. */
export function NewEventScreen() {
  const { data: options } = useSuspenseQuery(eventFormOptionsQuery)
  const t = useTranslations("Events")
  const router = useAppRouter()
  usePageTitle(t("newPage.title"))
  const action = useEventAction(
    (formData) => createEvent({ client, body: readEventForm(formData) as EventFormBody }),
    (created) => {
      if (created) router.push(eventManagementPath(created.id))
    }
  )

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-2">
        <PageBreadcrumb route="eventsNew" />
        <h1 className="font-heading text-2xl font-semibold">{t("newPage.title")}</h1>
        <p className="text-sm text-muted-foreground">{t("newPage.description")}</p>
      </div>
      <EventForm
        action={action}
        initial={{ ...EMPTY_EVENT_FORM, type: FIRST_TYPE, participationMode: DEFAULT_PARTICIPATION_MODE[FIRST_TYPE] }}
        options={options}
        unsavedSlot="new"
        submitLabel={t("newPage.submit")}
        cancelHref={ROUTES.eventsManage}
      />
    </main>
  )
}

export function NewEventScreenSkeleton() {
  const t = useTranslations("Events")
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-8 sm:px-6 lg:px-8" aria-busy="true">
      <div className="flex flex-col gap-2">
        <PageBreadcrumb route="eventsNew" />
        <h1 className="font-heading text-2xl font-semibold">{t("newPage.title")}</h1>
      </div>
      <FormSkeleton />
    </main>
  )
}

export function FormSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      {Array.from({ length: 4 }, (_, index) => (
        <Skeleton key={index} className="h-48 w-full rounded-xl" />
      ))}
    </div>
  )
}
