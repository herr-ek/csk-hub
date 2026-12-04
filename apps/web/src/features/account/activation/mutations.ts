import { activateAccount } from "@csk-hub/api-client"
import { mutationOptions } from "@tanstack/react-query"
import { formValue } from "@/core/api-client/form"
import { errorKind } from "@/core/api-client/result"
import { CommandError } from "@/shared/forms/command-state"

const FAILURES = [
  "password-required",
  "password-too-short",
  "confirm-password-required",
  "passwords-mismatch",
  "invalid-link"
] as const

type ActivationFailure = (typeof FAILURES)[number] | "unavailable"

/**
 * Sets the invited User's first password through the API, from the session their magic link
 * opened. Resolves to where the activated User goes next.
 */
export const activateAccountMutation = mutationOptions<"/", CommandError<ActivationFailure>, FormData>({
  mutationFn: async (formData) => {
    let result: Awaited<ReturnType<typeof activateAccount>>
    try {
      result = await activateAccount({
        body: {
          password: formValue(formData, "password") ?? "",
          confirmPassword: formValue(formData, "confirmPassword") ?? ""
        }
      })
    } catch {
      throw new CommandError("unavailable")
    }
    if (result.response?.ok) return "/"
    throw new CommandError(FAILURES.find((failure) => failure === errorKind(result.error)) ?? "unavailable")
  }
})
