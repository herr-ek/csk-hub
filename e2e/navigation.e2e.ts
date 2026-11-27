import { expect, type Page, test } from "@playwright/test"
import { fixtures, primaryNavigation, signIn, skeletons } from "./support"

/**
 * The four instant-navigation journeys. They run against the placeholder start page, whose data
 * is `GET /api/v1/me`; feature tickets add their own pages and reads to these journeys.
 */

const { alto } = fixtures

/** Long enough that a page waiting for the response would still show its loading state. */
const SLOW_API_MS = 5_000

/** Holds back every API response whose path is `path`; counts the requests. */
async function slowDown(page: Page, path: string) {
  const requests = { count: 0 }
  await page.route(
    (url) => url.pathname === path,
    async (route) => {
      requests.count++
      await new Promise((resolve) => setTimeout(resolve, SLOW_API_MS))
      await route.continue().catch(() => {})
    }
  )
  return requests
}

const greeting = (page: Page) => page.getByRole("heading", { level: 1, name: `Hi ${alto.name}` })
const startPage = (page: Page) => page.getByRole("link", { name: "CSK Hub", exact: true })

test("revisiting a page while its API response is slow shows the cached page and refreshes it", async ({ page }) => {
  await signIn(page, alto)
  await expect(greeting(page)).toBeVisible()

  await primaryNavigation(page).getByRole("link", { name: "News", exact: true }).click()
  await expect(page).toHaveURL(/\/news$/)
  // Suspense queries count as fresh for their first second; after that a revisit refreshes them.
  await page.waitForTimeout(1_500)
  const refreshes = await slowDown(page, "/api/v1/me")
  await page.goBack()

  await expect(greeting(page)).toBeVisible({ timeout: 1_000 })
  await expect(skeletons(page)).toHaveCount(0)
  await expect.poll(() => refreshes.count).toBeGreaterThan(0)
})

test("navigating between pages does not request the session again", async ({ page }) => {
  await signIn(page, alto)
  await expect(greeting(page)).toBeVisible()

  const sessionReads: string[] = []
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === "/api/auth/get-session") sessionReads.push(request.url())
  })
  for (const [name, path] of [
    ["News", /\/news$/],
    ["Events", /\/events$/],
    ["Members", /\/members$/]
  ] as const) {
    await primaryNavigation(page).getByRole("link", { name, exact: true }).click()
    await expect(page).toHaveURL(path)
  }
  await startPage(page).click()
  await expect(greeting(page)).toBeVisible()
  await page.goBack()
  await expect(page).toHaveURL(/\/members$/)

  expect(sessionReads).toEqual([])
})

test("a link preloaded on intent opens without a loading state", async ({ page }) => {
  await signIn(page, alto)
  // A fresh document, so nothing the start page reads is cached yet.
  await page.goto("/news")
  await expect(primaryNavigation(page)).toBeVisible()

  const preloaded = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/v1/me")
  await startPage(page).hover()
  await preloaded
  // Any read the page still waited for would now keep it loading.
  await slowDown(page, "/api/v1/me")
  await startPage(page).click()

  await expect(page).toHaveURL(/\/$/)
  await expect(greeting(page)).toBeVisible({ timeout: 1_000 })
  await expect(skeletons(page)).toHaveCount(0)
})

// The real-time ticket (#187) brings the activity stream; it turns this journey on against a
// feature page whose data a real-time event changes.
test.fixme("a real-time event updates an open page without a reload", async () => {})
