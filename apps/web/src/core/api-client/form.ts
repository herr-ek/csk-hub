/**
 * Readers that turn a submitted form into an API request body. Blank fields read as absent, so
 * the API's own validation decides what is required.
 */

/** A field's text, or undefined when it is missing or blank. */
export function formValue(formData: FormData, name: string): string | undefined {
  const raw = formData.get(name)
  return typeof raw === "string" && raw.trim() !== "" ? raw : undefined
}

/** A field's text, or "" when it is missing: for a field the API requires, which refuses a blank one. */
export function formText(formData: FormData, name: string): string {
  const raw = formData.get(name)
  return typeof raw === "string" ? raw : ""
}

/** Every non-blank value of a repeated field, such as a multi-select. */
export function formValues(formData: FormData, name: string): string[] {
  return formData.getAll(name).filter((raw): raw is string => typeof raw === "string" && raw.trim() !== "")
}

/** A checkbox or a hidden `"true"` flag. */
export function formFlag(formData: FormData, name: string): boolean {
  const raw = formData.get(name)
  return raw === "true" || raw === "on"
}
