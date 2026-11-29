import { useLocale } from "@/core/i18n/I18nProvider"

const CHOIR_TIME_ZONE = "Europe/Stockholm"

/** In the choir's own time zone and the reader's locale. */
export function PostTime({ date, withTime, className }: { date: Date; withTime?: boolean; className?: string }) {
  const locale = useLocale()
  const format = new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "long",
    year: "numeric",
    ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
    timeZone: CHOIR_TIME_ZONE
  })
  return (
    <time dateTime={date.toISOString()} className={className}>
      {format.format(date)}
    </time>
  )
}
