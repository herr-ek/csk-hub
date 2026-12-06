import { afterEach, expect, mock, test } from "bun:test"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { registerDom, typeInto } from "@test/dom"
import { act, type ReactNode } from "react"
import { createRoot, type Root } from "react-dom/client"
import { CommandError } from "./command-state"

// Base UI renders no dialog content under Happy DOM, so the dialog is a plain stand-in that the
// test opens itself.
let openDialog: (() => void) | undefined
mock.module("@/shared/ui/base/dialog", () => {
  const Pass = ({ children }: { children?: ReactNode }) => <>{children}</>
  return {
    Dialog: ({
      open,
      onOpenChange,
      children
    }: {
      open: boolean
      onOpenChange: (open: boolean) => void
      children: ReactNode
    }) => {
      openDialog = () => onOpenChange(true)
      return open ? <div>{children}</div> : null
    },
    DialogTrigger: () => null,
    DialogContent: ({ children }: { children?: ReactNode }) => <>{children}</>,
    DialogHeader: Pass,
    DialogTitle: Pass,
    DialogDescription: Pass,
    DialogClose: ({ children }: { children?: ReactNode }) => <button type="button">{children}</button>
  }
})
const { CommandDialog } = await import("./CommandDialog")

registerDom()
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let root: Root | undefined
let container: HTMLDivElement | undefined

afterEach(async () => {
  await act(async () => root?.unmount())
  container?.remove()
  for (const node of [...document.body.childNodes]) node.remove()
})

type Rename = { groupId: string; name: string }

const COPY = {
  title: "Rename the group",
  submitLabel: "Save",
  pendingLabel: "Saving",
  cancelLabel: "Cancel",
  successMessage: "Saved"
}

async function renameDialog(mutationFn: (input: Rename) => Promise<unknown>) {
  container = document.createElement("div")
  document.body.appendChild(container)
  root = createRoot(container)
  await act(async () =>
    root?.render(
      <QueryClientProvider client={new QueryClient()}>
        <CommandDialog
          trigger={<button type="button" />}
          defaultValues={{ groupId: "group-1", name: "Altos" }}
          mutation={{ mutationFn }}
          errorMessage={(error: "group-name-taken") => `failed: ${error}`}
          {...COPY}
        >
          {(form) => (
            <form.AppField name="name">{(field) => <field.InputField label={COPY.title} required />}</form.AppField>
          )}
        </CommandDialog>
      </QueryClientProvider>
    )
  )
  await act(async () => openDialog?.())
}

async function submit() {
  const form = document.querySelector("form")
  if (!form) throw new Error("The dialog's form is not open")
  await act(async () => {
    form.requestSubmit()
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
}

test("a command dialog sends its typed values, the hidden ones included, to its mutation", async () => {
  const sent: Rename[] = []
  await renameDialog(async (input) => {
    sent.push(input)
  })

  const name = document.querySelector<HTMLInputElement>("input[name='name']")
  if (!name) throw new Error("The name field is missing")
  expect(name.value).toBe("Altos")
  await act(async () => typeInto(name, "Sopranos"))
  await submit()

  expect(sent).toEqual([{ groupId: "group-1", name: "Sopranos" }])
  expect(document.querySelector("form")).toBeNull()
})

test("a refused command keeps the dialog open with what was typed and says why", async () => {
  await renameDialog(async () => {
    throw new CommandError("group-name-taken")
  })

  const name = document.querySelector<HTMLInputElement>("input[name='name']")
  if (!name) throw new Error("The name field is missing")
  await act(async () => typeInto(name, "Tenors"))
  await submit()

  expect(document.body.textContent).toContain("failed: group-name-taken")
  expect(document.querySelector<HTMLInputElement>("input[name='name']")?.value).toBe("Tenors")
})
