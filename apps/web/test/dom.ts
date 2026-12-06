import { GlobalRegistrator } from "@happy-dom/global-registrator"

/**
 * A DOM for the tests that need one — ProseMirror and React both do. Bun may run several
 * test files in one process, and registering Happy DOM twice throws, so every such file
 * asks for the DOM through here rather than registering it itself.
 *
 * Call it before the test touches `document` or `window`. Importing Tiptap or React does
 * not need one, so those can stay static imports.
 */
export function registerDom(): void {
  if (GlobalRegistrator.isRegistered) return
  const { fetch, Headers, Request, Response } = globalThis
  GlobalRegistrator.register({ url: "http://localhost:3000" })
  // Happy DOM's versions drop the Cookie header as a browser would, which signs out server
  // tests that run later in the same process.
  Object.assign(globalThis, { fetch, Headers, Request, Response })
}

/**
 * Types `value` into a field so React's `onChange` sees it. React reads the DOM once, at import,
 * and may find none yet; it then listens for typing as in a browser without input events, through
 * the focused field's key presses, so this sends both kinds.
 */
export function typeInto(field: HTMLInputElement | HTMLTextAreaElement, value: string): void {
  field.focus()
  field.dispatchEvent(new FocusEvent("focusin", { bubbles: true }))
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field), "value")?.set?.call(field, value)
  for (const type of ["input", "keyup"]) field.dispatchEvent(new Event(type, { bubbles: true }))
}
