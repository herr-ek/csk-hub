import { expect, test } from "@playwright/test"
import { chooseLocale, fixtures, primaryNavigation, signIn, submitLogin } from "./support"

const { alto, admin } = fixtures

test("a signed-out member opening a protected page signs in and returns to it", async ({ page }) => {
  await chooseLocale(page, "en")
  await page.goto("/members?q=tenor")

  await expect(page).toHaveURL(/\/login\?returnTo=%2Fmembers%3Fq%3Dtenor$/)
  await submitLogin(page, alto.email)

  await expect(page).toHaveURL(/\/members\?q=tenor$/)
  await expect(primaryNavigation(page)).toBeVisible()
})

test("a wrong password keeps the member on the login screen with an explanation", async ({ page }) => {
  await chooseLocale(page, "en")
  await page.goto("/login")

  const response = await submitLogin(page, alto.email, "not-the-password")

  expect(response.status()).toBe(401)
  await expect(page.getByText("Unable to sign in. Check your email or username and password")).toBeVisible()
  await expect(page).toHaveURL(/\/login$/)
})

test("a signed-in member opening the login page goes to their start page", async ({ page }) => {
  await signIn(page, alto)

  await page.goto("/login")

  await expect(page).toHaveURL(/\/$/)
  await expect(page.getByRole("heading", { level: 1, name: `Hi ${alto.name.split(" ")[0]}` })).toBeVisible()
})

test("an ordinary member has no administration link and is refused administration in the app", async ({ page }) => {
  await signIn(page, alto)

  await expect(primaryNavigation(page).getByRole("link", { name: "News" })).toBeVisible()
  await expect(primaryNavigation(page).getByRole("link", { name: "Admin" })).toHaveCount(0)
  // The SPA serves every web path; the shell stays and the page shows the denial.
  await page.goto("/admin/users")
  await expect(page.getByRole("heading", { level: 1, name: "No access" })).toBeVisible()
  await expect(primaryNavigation(page)).toBeVisible()
})

test("an Admin sees the administration link", async ({ page }) => {
  await signIn(page, admin)

  await expect(primaryNavigation(page).getByRole("link", { name: "Admin" })).toBeVisible()
})

test("on a phone, the menu and the quick-access bar navigate", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await signIn(page, alto)

  await page.getByRole("button", { name: "Open menu" }).click()
  await primaryNavigation(page).getByRole("link", { name: "Members" }).click()
  await expect(page).toHaveURL(/\/members$/)

  await page.getByRole("link", { name: "Events" }).last().click()
  await expect(page).toHaveURL(/\/events$/)
})

test("an unknown path shows Page not found inside the app", async ({ page }) => {
  await signIn(page, alto)

  await page.goto("/no-such-page")

  await expect(page.getByRole("heading", { level: 1, name: "Page not found" })).toBeVisible()
  await expect(primaryNavigation(page)).toBeVisible()
})

test("a locale bundle failure offers to reload the app", async ({ page }) => {
  await chooseLocale(page, "de")
  const localeBundle = (url: URL) => /\/(messages\/de\.json|assets\/de-[\w-]+\.js)$/.test(url.pathname)
  await page.route(localeBundle, (route) => route.abort())

  await page.goto("/login")
  await expect(page.getByRole("heading", { name: "CSK Hub konnte nicht geladen werden" })).toBeVisible()

  await page.unroute(localeBundle)
  await page.getByRole("button", { name: "Seite neu laden" }).click()
  await expect(page.getByRole("heading", { name: "Anmelden" })).toBeVisible()
})

test("an initial session failure can be retried", async ({ page }) => {
  await signIn(page, alto)
  await chooseLocale(page, "de")
  const sessionRead = (url: URL) => url.pathname === "/api/auth/get-session"
  await page.route(sessionRead, (route) => route.fulfill({ status: 500, json: { code: "INTERNAL" } }))

  await page.goto("/members")
  await expect(page.getByRole("heading", { name: "Etwas ist schiefgelaufen" })).toBeVisible()

  await page.unroute(sessionRead)
  await page.getByRole("button", { name: "Erneut versuchen" }).click()
  await expect(page.getByRole("heading", { name: "Mitglieder", exact: true })).toBeVisible()
})

test("signing out returns to the login screen and protects the app again", async ({ page }) => {
  await signIn(page, alto)

  await page.getByRole("button", { name: "My account" }).click()
  await page.getByRole("button", { name: "Logout" }).click()

  await expect(page).toHaveURL(/\/login$/)
  await page.goto("/")
  await expect(page).toHaveURL(/\/login\?returnTo=%2F$/)
})

test("the manifest, icons and service worker are served", async ({ page }) => {
  const manifest = await page.request.get("/manifest.webmanifest")
  expect(manifest.ok()).toBe(true)
  expect((await manifest.json()).name).toBe("CSK Hub")
  expect((await page.request.get("/web-app-manifest-192x192.png")).ok()).toBe(true)

  await signIn(page, alto)
  await expect
    .poll(() => page.evaluate(async () => Boolean(await navigator.serviceWorker.getRegistration("/"))))
    .toBe(true)
})
