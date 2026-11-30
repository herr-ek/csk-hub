import { expect } from "@playwright/test"
import { chooseLocale, submitLogin } from "./support"
import { totp } from "./totp"
import { test } from "./user-fixtures"

function invitationLink(token: string) {
  return `/api/auth/magic-link/verify?token=${token}&callbackURL=%2Factivate&errorCallbackURL=%2Factivation-failed`
}

test("a member with an authenticator app completes sign-in with its code", async ({ page, users }) => {
  const secure = await users.withTotp("Secure Sam")
  await chooseLocale(page, "en")
  await page.goto("/login")
  await submitLogin(page, secure.email)

  await expect(page).toHaveURL(/\/two-factor/)
  await page.getByLabel("Security code").fill(totp(secure.totpSecret))
  await page.getByRole("button", { name: "Verify", exact: true }).click()

  await expect(page.getByRole("heading", { level: 1, name: `Hi ${secure.name.split(" ")[0]}` })).toBeVisible()
})

test("an invited member activates their account from a valid link", async ({ page, users }) => {
  const invitee = await users.create("Invited Ines", { invited: true })
  await chooseLocale(page, "en")
  const token = await users.storeEmailToken(
    (token) => `magic-link:${token}`,
    JSON.stringify({ type: "magic-link", email: invitee.email, name: invitee.name })
  )
  await page.goto(invitationLink(token))

  await expect(page).toHaveURL(/\/activate$/)
  await page.getByLabel("Password", { exact: true }).fill("activated-password")
  await page.getByLabel("Confirm password").fill("activated-password")
  await page.getByRole("button", { name: "Activate account" }).click()

  await expect(page.getByRole("heading", { level: 1, name: `Hi ${invitee.name.split(" ")[0]}` })).toBeVisible()
})

test("an expired invitation link explains itself and offers a fresh link", async ({ page, users }) => {
  const invitee = await users.create("Invited Ines", { invited: true })
  await chooseLocale(page, "en")
  const token = await users.storeEmailToken(
    (token) => `magic-link:${token}`,
    JSON.stringify({ type: "magic-link", email: invitee.email, name: invitee.name }),
    "-1 hour"
  )
  await page.goto(invitationLink(token))

  await expect(page).toHaveURL(/\/activation-failed/)
  await expect(page.getByRole("heading", { name: "Activation link expired" })).toBeVisible()
  await expect(page.getByRole("link", { name: "Request a fresh password link" })).toBeVisible()
})

test("a member resets a forgotten password from the emailed link and is signed in", async ({ page, users }) => {
  const forgetful = await users.create("Forgetful Fia")
  await chooseLocale(page, "en")
  const token = await users.storeEmailToken((token) => `reset-password:${token}`, forgetful.id)

  await page.goto(`/reset-password?token=${token}`)
  await page.getByLabel("Email").fill(forgetful.email)
  await page.getByLabel("New password", { exact: true }).fill("a-better-password")
  await page.getByLabel("Confirm new password").fill("a-better-password")
  await page.getByRole("button", { name: "Update password" }).click()

  await expect(page.getByRole("heading", { level: 1, name: `Hi ${forgetful.name.split(" ")[0]}` })).toBeVisible()
})

test("requesting a reset link confirms without saying whether the account exists", async ({ page }) => {
  await chooseLocale(page, "en")
  await page.goto("/forgot-password")

  await page.getByLabel("Email").fill("nobody@example.test")
  await page.getByRole("button", { name: "Send reset link" }).click()

  await expect(page.getByText("Check your email")).toBeVisible()
})
