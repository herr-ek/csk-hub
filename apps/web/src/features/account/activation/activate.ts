import { activateAccount as activate } from "@csk-hub/api-client"
import { ROUTES } from "@csk-hub/shared/core/navigation/site"
import { browserApiClient } from "@/core/api-client/browser"
import { formValue } from "@/core/api-client/form"
import { errorKind } from "@/core/api-client/result"

const FAILURES = [
  "password-required",
  "password-too-short",
  "confirm-password-required",
  "passwords-mismatch",
  "invalid-link"
] as const

type ActivationFailure = (typeof FAILURES)[number] | "unavailable"

export type ActivationState =
  | { status: "idle" }
  | { status: "error"; kind: ActivationFailure }
  | { status: "success"; redirectTo: typeof ROUTES.home }

/** Sets the invited User's first password through the API, from the session their magic link opened. */
export async function activateAccount(_state: ActivationState, formData: FormData): Promise<ActivationState> {
  try {
    const { error, response } = await activate({
      client: browserApiClient,
      body: {
        password: formValue(formData, "password") ?? "",
        confirmPassword: formValue(formData, "confirmPassword") ?? ""
      }
    })
    if (response?.ok) return { status: "success", redirectTo: ROUTES.home }
    const kind = FAILURES.find((failure) => failure === errorKind(error))
    return { status: "error", kind: kind ?? "unavailable" }
  } catch {
    return { status: "error", kind: "unavailable" }
  }
}
