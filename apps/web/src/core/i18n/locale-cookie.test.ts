import { afterAll, beforeAll, beforeEach, describe, expect, test } from "bun:test"
import { readBrowserLocaleCookie, writeBrowserLocaleCookie } from "./locale-cookie"

/** A browser's cookie jar for one path; Happy DOM keeps a `max-age=0` cookie instead of deleting it. */
const jar = new Map<string, string>()
const browserDocument = {
  get cookie() {
    return [...jar].map(([name, value]) => `${name}=${value}`).join("; ")
  },
  set cookie(written: string) {
    const [pair = "", ...attributes] = written.split("; ")
    const [name = "", value = ""] = pair.split("=")
    if (attributes.some((attribute) => attribute.toLowerCase() === "max-age=0")) jar.delete(name)
    else jar.set(name, value)
  }
}

const originalDocument = Object.getOwnPropertyDescriptor(globalThis, "document")
beforeAll(() => Object.defineProperty(globalThis, "document", { value: browserDocument, configurable: true }))
afterAll(() => {
  if (originalDocument) Object.defineProperty(globalThis, "document", originalDocument)
  else Reflect.deleteProperty(globalThis, "document")
})
beforeEach(() => jar.clear())

describe("the browser's locale cookie", () => {
  test("reads back the choice it wrote", () => {
    writeBrowserLocaleCookie("de")

    expect(readBrowserLocaleCookie()).toBe("de")
    expect(document.cookie).toBe("LOCALE=de")
  })

  test("moves a choice from the old NEXT_LOCALE cookie to LOCALE", () => {
    document.cookie = "NEXT_LOCALE=de; path=/"

    expect(readBrowserLocaleCookie()).toBe("de")
    expect(document.cookie).toBe("LOCALE=de")
  })

  test("prefers LOCALE over the old cookie", () => {
    document.cookie = "NEXT_LOCALE=de; path=/"
    document.cookie = "LOCALE=en; path=/"

    expect(readBrowserLocaleCookie()).toBe("en")
  })

  test("ignores an unsupported locale in the old cookie", () => {
    document.cookie = "NEXT_LOCALE=fr; path=/"

    expect(readBrowserLocaleCookie()).toBeUndefined()
    expect(document.cookie).toBe("NEXT_LOCALE=fr")
  })
})
