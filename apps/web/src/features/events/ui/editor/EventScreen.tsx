import { readEventForm } from "@csk-hub/shared/features/events/form-input"
import { useSuspenseQuery } from "@tanstack/react-query"
import { browserApiClient as client } from "@/core/api-client/browser"
import { type EventForm as EventFormBody, updateEvent } from "@/core/api-client/generated"
import { useTranslations } from "@/core/i18n/translations"
import { PageBreadcrumb } from "@/core/navigation/PageBreadcrumb"
import { usePageTitle } from "@/core/navigation/page-title"
import { useParam } from "@/core/navigation/Routing"
import { Skeleton } from "@/shared/ui/base/skeleton"
import { eventEditorQuery } from "../../queries"
import { useEventAction } from "../commands"
import { EventResponses } from "../responses/EventResponses"
import { StatusBadge } from "../StatusBadge"
import { EventForm } from "./EventForm"
import { EventLifecycle } from "./EventLifecycle"
import { FormSkeleton } from "./NewEventScreen"

/** An Event's management page: its lifecycle, its Responses for Admins, and the form. */
export function EventScreen() {
  const { data: editor } = useSuspenseQuery(eventEditorQuery(useParam("eventId")))
  const t = useTranslations("Events")
  usePageTitle(editor.title)
  const action = useEventAction((formData) =>
    updateEvent({ client, path: { eventId: editor.id }, body: readEventForm(formData) as EventFormBody })
  )

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-2">
        <PageBreadcrumb route="eventsManage" current={editor.title} />
        <h1 className="flex flex-wrap items-center gap-2 font-heading text-2xl font-semibold">
          <span className={editor.status === "Cancelled" ? "line-through" : undefined}>{editor.title}</span>
          <StatusBadge status={editor.status} />
        </h1>
      </div>
      <EventLifecycle eventId={editor.id} title={editor.title} status={editor.status} impact={editor.impact} />
      {editor.responses ? <EventResponses view={editor.responses} /> : null}
      <EventForm
        action={action}
        initial={editor.values}
        options={editor.options}
        unsavedSlot={editor.id}
        submitLabel={t("editPage.submit")}
      />
    </main>
  )
}

export function EventScreenSkeleton() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-8 sm:px-6 lg:px-8" aria-busy="true">
      <div className="flex flex-col gap-2">
        <PageBreadcrumb route="eventsManage" current={<Skeleton className="h-4 w-32" />} />
        <Skeleton className="h-8 w-64" />
      </div>
      <Skeleton className="h-28 w-full rounded-xl" />
      <FormSkeleton />
    </main>
  )
}
