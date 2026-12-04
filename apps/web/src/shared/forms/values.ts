/** A text field the command may leave out: blank, or only spaces, reads as absent, so the API's own validation decides. */
export function optionalText(value: string | undefined): string | undefined {
  return value === undefined || value.trim() === "" ? undefined : value
}
