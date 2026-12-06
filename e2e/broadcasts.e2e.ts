import { expect, test } from "@playwright/test"
import { fixtures, signIn } from "./support"

const realtime = Boolean(process.env.REDIS_URL || process.env.E2E_STACK)

test("an Admin sends to a selected User and they receive the in-app notification", async ({ page, browser }) => {
  test.skip(!realtime, "Live broadcasts need Redis (REDIS_URL).")
  const message = `Rehearsal moved to Aula ${crypto.randomUUID().slice(0, 8)}`
  const context = await browser.newContext()
  try {
    const receiving = await context.newPage()
    const connected = receiving.waitForResponse(
      (response) => new URL(response.url()).pathname === "/api/realtime/events" && response.status() === 200
    )
    await signIn(receiving, fixtures.alto)
    await connected

    await signIn(page, fixtures.admin)
    await page.goto("/admin/notifications")
    await page.getByLabel("Search users").fill(fixtures.alto.email)
    await page.getByRole("option", { name: new RegExp(fixtures.alto.username) }).click()
    const card = page.locator("[data-slot=card]").filter({
      has: page.getByRole("button", { name: "Send to selected users", exact: true })
    })
    await card.getByLabel("Enter the notification message").fill(message)
    await card.getByRole("button", { name: "Send to selected users", exact: true }).click()
    await expect(card.getByRole("alert")).toHaveText("Notifications queued for 1 member.")
    await expect(receiving.getByText(message, { exact: true })).toBeVisible()
  } finally {
    await context.close()
  }
})

test("an Admin sends a broadcast to all and sees the delivery outcome", async ({ page }) => {
  await signIn(page, fixtures.admin)
  await page.goto("/admin/notifications")
  const card = page.locator("[data-slot=card]").filter({
    has: page.getByRole("button", { name: "Send to all", exact: true })
  })
  await card.getByLabel("Enter the notification message").fill("Rehearsal moved to Aula")
  await card.getByRole("button", { name: "Send to all", exact: true }).click()
  const outcome = realtime ? /Notifications queued for \d+ members\./ : "No active notification subscriptions."
  await expect(card.getByRole("alert")).toHaveText(outcome)
})
