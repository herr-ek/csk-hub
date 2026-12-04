import { minPasswordLength } from "@csk-hub/shared/shared/schemas"
import { useMutation } from "@tanstack/react-query"
import { getRouteApi, Link } from "@tanstack/react-router"
import { useSessionChanged } from "@/core/auth/session-sync"
import { useTranslations } from "@/core/i18n/translations"
import { InputField } from "@/shared/forms/fields"
import { Button } from "@/shared/ui/base/button"
import { FieldError, FieldGroup } from "@/shared/ui/base/field"
import { activateAccountMutation } from "./mutations"

const activateRoute = getRouteApi("/_public/activate")

export function ActivationForm() {
  const t = useTranslations("Public.activation")
  const sessionChanged = useSessionChanged()
  const { error } = activateRoute.useSearch()
  const activate = useMutation(activateAccountMutation)
  const failure = activate.error?.kind
  const invalidLink = failure === "invalid-link" || error === "INVALID_TOKEN"

  // Settles with the mutation, so React resets the fields afterwards, as for any form action.
  async function submit(formData: FormData) {
    await activate
      .mutateAsync(formData, { onSuccess: (redirectTo) => void sessionChanged(redirectTo) })
      .catch(() => undefined)
  }

  if (activate.isSuccess)
    return (
      <>
        <header>
          <h1 className="text-2xl font-semibold">{t("completeTitle")}</h1>
          <p>{t("completeDescription")}</p>
        </header>
        <Link className="underline" to={activate.data}>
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
        <form action={submit} className="space-y-4">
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
              {failure === "password-too-short"
                ? t("errors.password-too-short", { count: minPasswordLength })
                : failure
                  ? t(`errors.${failure}`)
                  : undefined}
            </FieldError>
          </FieldGroup>
          <Button type="submit" disabled={activate.isPending}>
            {activate.isPending ? t("submitting") : t("submit")}
          </Button>
        </form>
      )}
    </>
  )
}
