import { ROUTES } from "@csk-hub/shared/core/navigation/site"
import { VOICE_DIVISIONS, type VoiceDivision } from "@csk-hub/shared/features/voice/model"
import { useQueryClient } from "@tanstack/react-query"
import { type FormEvent, useState, useTransition } from "react"
import { browserApiClient } from "@/core/api-client/browser"
import { updateProfile } from "@/core/api-client/generated"
import { useTranslations } from "@/core/i18n/translations"
import { Link } from "@/core/navigation/Routing"
import { Button, buttonVariants } from "@/shared/ui/base/button"
import { Card, CardContent } from "@/shared/ui/base/card"
import { Checkbox } from "@/shared/ui/base/checkbox"
import { membersQueryKey } from "../queries"

type SaveState =
  | { status: "idle" }
  | { status: "success"; voices: VoiceDivision[] }
  | { status: "error"; error: "sign-in-required" | "invalid-voices" | "unexpected" }

async function saveVoices(memberId: string, voices: VoiceDivision[]): Promise<SaveState> {
  try {
    const { data, response } = await updateProfile({
      client: browserApiClient,
      path: { memberId },
      body: { voices }
    })
    if (data) return { status: "success", voices: data.voices }
    // A 401 also reloads the session, which takes the member to sign-in.
    if (response?.status === 401) return { status: "error", error: "sign-in-required" }
    if (response?.status === 400) return { status: "error", error: "invalid-voices" }
    return { status: "error", error: "unexpected" }
  } catch {
    return { status: "error", error: "unexpected" }
  }
}

export function EditProfileForm({ memberId, initialVoices }: { memberId: string; initialVoices: VoiceDivision[] }) {
  const t = useTranslations("MemberProfiles")
  const queryClient = useQueryClient()
  const [voices, setVoices] = useState(initialVoices)
  const [state, setState] = useState<SaveState>({ status: "idle" })
  const [pending, startTransition] = useTransition()
  const savedVoices = state.status === "success" ? state.voices : initialVoices
  const changed = voices.length !== savedVoices.length || voices.some((voice) => !savedVoices.includes(voice))

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    startTransition(async () => {
      const result = await saveVoices(memberId, voices)
      setState(result)
      if (result.status === "success") await queryClient.invalidateQueries({ queryKey: membersQueryKey })
    })
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-5">
      <Card>
        <CardContent>
          <fieldset disabled={pending} aria-describedby="voice-capabilities-description">
            <legend className="mb-2 font-heading text-lg font-semibold">{t("canSing")}</legend>
            <p id="voice-capabilities-description" className="mb-5 text-sm text-muted-foreground">
              {t("capabilitiesDescription")}
            </p>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {VOICE_DIVISIONS.map((voice) => (
                <label
                  key={voice}
                  htmlFor={`voice-${voice}`}
                  className="flex min-h-14 cursor-pointer items-center gap-3 rounded-2xl border px-4 py-3 has-data-checked:border-primary has-data-checked:bg-primary/5"
                >
                  <Checkbox
                    id={`voice-${voice}`}
                    name="voices"
                    value={voice}
                    checked={voices.includes(voice)}
                    disabled={pending}
                    onCheckedChange={(checked) =>
                      setVoices((current) =>
                        checked ? [...current, voice] : current.filter((value) => value !== voice)
                      )
                    }
                  />
                  <span className="font-medium">{voice}</span>
                </label>
              ))}
            </div>
          </fieldset>
        </CardContent>
      </Card>
      {state.status === "error" ? (
        <p className="text-sm text-destructive" role="alert">
          {t(`editErrors.${state.error}`)}
        </p>
      ) : null}
      {state.status === "success" && !changed ? (
        <p className="text-sm" role="status">
          {t("profileSaved")}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={pending || !changed}>
          {t(pending ? "savingProfile" : "saveProfile")}
        </Button>
        <Link href={ROUTES.account} className={buttonVariants({ variant: "outline" })}>
          {t("backToProfile")}
        </Link>
      </div>
    </form>
  )
}
