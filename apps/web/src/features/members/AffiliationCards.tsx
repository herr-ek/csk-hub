import type { MemberGroup, MemberProfile } from "@/core/api-client/generated"
import { useFormatter, useTranslations } from "@/core/i18n/translations"
import { useGroupLabel } from "@/features/org-structure/group-label"
import { Badge } from "@/shared/ui/base/badge"
import { Card, CardContent, CardHeader } from "@/shared/ui/base/card"
import { usePositionLabel } from "./group-label"

function Positions({ positions }: { positions: MemberGroup["positions"] }) {
  const label = usePositionLabel()
  return positions.length ? (
    <div className="flex flex-wrap gap-2">
      {positions.map((position) => (
        <Badge key={position.id} variant="secondary">
          {label(position)}
        </Badge>
      ))}
    </div>
  ) : null
}

export function MemberGroupsCard({ groups }: { groups: MemberGroup[] }) {
  const label = useGroupLabel()
  return (
    <Card>
      <CardContent>
        <ul className="divide-y">
          {groups.map((group) => (
            <li key={group.groupId} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <span className="font-medium">{label(group.label)}</span>
              <Positions positions={group.positions} />
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  )
}

/** Keeps Choir tenure, Section Voice and the singer's assignment distinct. */
export function ChoirCard({ choir }: { choir: MemberProfile["choirs"][number] }) {
  const t = useTranslations("MemberProfiles")
  const format = useFormatter()
  const label = useGroupLabel()
  const section = choir.section
  return (
    <Card className="border-t-4 border-primary/40">
      <CardHeader>
        <h3 className="font-heading text-xl font-semibold">{label(choir.label)}</h3>
        <p className="text-sm text-muted-foreground">
          {t("memberSince", {
            date: format.dateTime(new Date(`${choir.startDate}T12:00:00Z`), {
              month: "long",
              year: "numeric",
              timeZone: "UTC"
            })
          })}
        </p>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <Positions positions={choir.positions} />
        {section ? (
          <div className="rounded-2xl bg-primary/5 p-4">
            <p className="mb-2 text-xs text-muted-foreground">{t("section")}</p>
            <p className="font-medium">{label(section.label)}</p>
            {section.label.sectionVoice && section.label.sectionVoice !== section.voice ? (
              <p className="mt-1 text-sm text-muted-foreground">
                {t("sectionVoice", { voice: section.label.sectionVoice })}
              </p>
            ) : null}
            {section.voice ? (
              <p className="mt-1 text-sm text-muted-foreground">{t("assignedVoice", { voice: section.voice })}</p>
            ) : null}
            {section.positions.length ? (
              <div className="mt-2">
                <Positions positions={section.positions} />
              </div>
            ) : null}
          </div>
        ) : null}
      </CardContent>
    </Card>
  )
}
