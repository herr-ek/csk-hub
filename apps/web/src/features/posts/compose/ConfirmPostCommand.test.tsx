import { afterEach, expect, mock, test } from "bun:test"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { registerDom } from "@test/dom"
import type { ComponentProps } from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { I18nProvider } from "@/core/i18n/I18nProvider"
import { getMessages } from "@/core/i18n/messages"

const dialog = await import("@/shared/ui/base/alert-dialog")
const RootDialog = dialog.AlertDialog
let openDialog: (() => void) | undefined
let dialogOpen: boolean | undefined
mock.module("@/shared/ui/base/alert-dialog", () => ({
  ...dialog,
  AlertDialog: (props: ComponentProps<typeof dialog.AlertDialog>) => {
    dialogOpen = props.open
    openDialog = () => props.onOpenChange?.(true, {} as Parameters<NonNullable<typeof props.onOpenChange>>[1])
    return <RootDialog {...props} />
  }
}))
const { ConfirmPostCommand } = await import("./ConfirmPostCommand")

registerDom()
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let root: Root | undefined
let container: HTMLDivElement | undefined

afterEach(async () => {
  await act(async () => root?.unmount())
  container?.remove()
})

test.each(["unpublish", "discard"] as const)(
  "%s keeps the confirmed revision through a live refresh",
  async (command) => {
    container = document.createElement("div")
    document.body.appendChild(container)
    root = createRoot(container)
    const confirmed: number[] = []
    const mutation = {
      mutationFn: async ({ revision }: { revision: number }) => {
        confirmed.push(revision)
      }
    }
    const queryClient = new QueryClient()
    const render = async (revision: number) =>
      act(async () =>
        root?.render(
          <QueryClientProvider client={queryClient}>
            <I18nProvider initial={{ locale: "en", messages: getMessages("en") }}>
              <ConfirmPostCommand command={command} revision={revision} mutation={mutation} onDone={async () => {}} />
            </I18nProvider>
          </QueryClientProvider>
        )
      )

    await render(5)
    await act(async () => openDialog?.())
    expect(dialogOpen).toBe(true)

    await render(6)
    const form = container.querySelector("form")
    if (!form) throw new Error("Missing confirmation form")
    await act(async () => {
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }))
    })
    expect(confirmed).toEqual([5])
  }
)
