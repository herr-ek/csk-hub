import { expect } from "@playwright/test"
import { E2E_ORIGIN } from "./fixtures"
import { signIn, sql } from "./support"
import { test } from "./user-fixtures"

test("a browser without a choice starts in Swedish, and its own choice persists across reloads", async ({ page }) => {
  await page.goto("/login")
  await expect(page.getByRole("heading", { level: 1, name: "Logga in" })).toBeVisible()
  await expect(page.locator("html")).toHaveAttribute("lang", "sv")

  await page.getByRole("combobox", { name: "Språk" }).click()
  await page.getByRole("option", { name: "Deutsch" }).click()
  await expect(page.getByRole("heading", { level: 1, name: "Anmelden" })).toBeVisible()

  await page.reload()
  await expect(page.getByRole("heading", { level: 1, name: "Anmelden" })).toBeVisible()
  expect((await page.context().cookies()).find((cookie) => cookie.name === "LOCALE")?.value).toBe("de")
})

test("a choice kept in the old NEXT_LOCALE cookie carries over to LOCALE", async ({ page }) => {
  await page.context().addCookies([{ name: "NEXT_LOCALE", value: "de", url: E2E_ORIGIN }])

  await page.goto("/login")
  await expect(page.getByRole("heading", { level: 1, name: "Anmelden" })).toBeVisible()
  const cookies = (await page.context().cookies()).filter((cookie) => cookie.name.endsWith("LOCALE"))
  expect(cookies.map(({ name, value }) => ({ name, value }))).toEqual([{ name: "LOCALE", value: "de" }])
})

test("a signed-in member's choice is saved, and a new browser starts in it", async ({ browser, page, users }) => {
  const changer = await users.create("Changing Chris")
  await signIn(page, changer)
  await page.goto("/privacy")

  const saved = page.waitForResponse(
    (response) => response.request().method() === "PUT" && new URL(response.url()).pathname === "/api/v1/account/locale"
  )
  await page.getByRole("combobox", { name: "Language" }).click()
  await page.getByRole("option", { name: "Deutsch" }).click()
  expect((await saved).status()).toBe(204)
  const stored = await sql("select preferences from user_preferences where user_id = $1", [changer.id])
  expect(stored.rows[0]?.preferences).toMatchObject({ locale: "de" })

  // Clear the English cookie set by the sign-in helper before opening either page directly.
  const other = await browser.newPage()
  try {
    await signIn(other, changer)
    await other.context().clearCookies({ name: "LOCALE" })
    await other.goto("/privacy")
    await expect(other.getByRole("heading", { level: 1, name: "Datenschutzerklärung" })).toBeVisible()
    await expect(other.locator("html")).toHaveAttribute("lang", "de")
    expect((await other.context().cookies()).find((cookie) => cookie.name === "LOCALE")?.value).toBe("de")

    await other.context().clearCookies({ name: "LOCALE" })
    await other.addInitScript(() => {
      // React's first render replaces the start-up indicator that index.html puts in #root.
      const observer = new MutationObserver(() => {
        const first = document.getElementById("root")?.firstElementChild
        if (first && !first.classList.contains("startup")) {
          document.documentElement.dataset.firstRenderLocale = document.documentElement.lang
          observer.disconnect()
        }
      })
      observer.observe(document, { childList: true, subtree: true })
    })
    await other.goto("/")
    await expect(other.getByRole("heading", { level: 1, name: `Hallo ${changer.name.split(" ")[0]}` })).toBeVisible()
    await expect(other.locator("html")).toHaveAttribute("data-first-render-locale", "de")
  } finally {
    await other.context().close()
  }
})

test("a failed locale lookup lets a signed-in visitor start in Swedish", async ({ page, users }) => {
  await signIn(page, await users.create("Locale Robin"))
  await page.context().clearCookies({ name: "LOCALE" })
  await page.route("**/api/v1/me/capabilities", (route) => route.abort())

  await page.goto("/privacy")
  await expect(page.locator("html")).toHaveAttribute("lang", "sv")
  await expect(page.getByRole("heading", { level: 1, name: "Integritetspolicy" })).toBeVisible()
  expect((await page.context().cookies()).find((cookie) => cookie.name === "LOCALE")).toBeUndefined()
})
