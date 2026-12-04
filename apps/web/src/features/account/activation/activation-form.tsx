import { minPasswordLength } from "@csk-hub/shared/shared/schemas"
import { getRouteApi, Link } from "@tanstack/react-router"
import { useActionState, useEffect } from "react"
import { useSessionChanged } from "@/core/auth/session-sync"
import { useTranslations } from "@/core/i18n/translations"
import { InputField } from "@/shared/forms/fields"
import { Button } from "@/shared/ui/base/button"
import { FieldError, FieldGroup } from "@/shared/ui/base/field"
import { type ActivationState, activateAccount } from "./activate"

const activateRoute = getRouteApi("/_public/activate")

export function ActivationForm() {
  const t = useTranslations("Public.activation")
  const sessionChanged = useSessionChanged()
  const { error } = activateRoute.useSearch()
  const [state, action, pending] = useActionState<ActivationState, FormData>(activateAccount, { status: "idle" })
  const invalidLink = (state.status === "error" && state.kind === "invalid-link") || error === "INVALID_TOKEN"

  useEffect(() => {
    if (state.status === "success") void sessionChanged(state.redirectTo)
  }, [sessionChanged, state])

  if (state.status === "success")
    return (
      <>
        <header>
          <h1 className="text-2xl font-semibold">{t("completeTitle")}</h1>
          <p>{t("completeDescription")}</p>
        </header>
        <Link className="underline" to={state.redirectTo}>
          {t("continue")}
        </Link>
      </>
    )

  return (
    <>
      <header>
        <h1 className="text-2xl font-semibold">{t("title")}</h1>
        <p className="text-muted-foreground">{t("description")}</p>
      </header>
      {invalidLink ? (
        <div className="space-y-2">
          <p className="text-destructive">{t("invalidLink")}</p>
          <Link className="underline" to="/forgot-password">
            {t("requestFreshLink")}
          </Link>
        </div>
      ) : (
        <form action={action} className="space-y-4">
          <FieldGroup>
            <InputField
              label={t("password")}
              name="password"
              type="password"
              autoComplete="new-password"
              minLength={minPasswordLength}
            />
            <InputField
              label={t("confirmPassword")}
              name="confirmPassword"
              type="password"
              autoComplete="new-password"
              minLength={minPasswordLength}
            />
            <FieldError>
              {state.status === "error"
                ? state.kind === "password-too-short"
                  ? t("errors.password-too-short", { count: minPasswordLength })
                  : t(`errors.${state.kind}`)
                : undefined}
            </FieldError>
          </FieldGroup>
          <Button type="submit" disabled={pending}>
            {pending ? t("submitting") : t("submit")}
          </Button>
        </form>
      )}
    </>
  )
}
