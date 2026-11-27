import { createHash } from "node:crypto"
import { expect, test } from "@playwright/test"
import { E2E_OIDC_REDIRECT_URI } from "./fixtures"
import { fixtures, signIn } from "./support"

const { alto, tenor, oidcClient } = fixtures

function authorizePath(scope = "openid profile") {
  const verifier = "v".repeat(64)
  const challenge = createHash("sha256").update(verifier).digest("base64url")
  return `/api/auth/oauth2/authorize?${new URLSearchParams({
    client_id: oidcClient.clientId,
    redirect_uri: E2E_OIDC_REDIRECT_URI,
    response_type: "code",
    scope,
    state: "journey-state",
    code_challenge: challenge,
    code_challenge_method: "S256"
  })}`
}

test("a member allows a Hub OIDC client and the client receives a code", async ({ page }) => {
  await signIn(page, alto)
  const callback = page.waitForRequest((request) => request.url().startsWith(E2E_OIDC_REDIRECT_URI))
  await page.route(`${E2E_OIDC_REDIRECT_URI}**`, (route) => route.fulfill({ status: 200, body: "signed in" }))

  await page.goto(authorizePath())
  await expect(page).toHaveURL(/\/oauth\/consent\?/)
  await expect(page.getByRole("heading", { level: 1, name: `Sign in to ${oidcClient.name}` })).toBeVisible()
  await expect(page.getByText("oidc-client.example.test")).toBeVisible()
  await page.getByRole("button", { name: "Allow" }).click()

  const answer = new URL((await callback).url())
  expect(answer.searchParams.get("state")).toBe("journey-state")
  expect(answer.searchParams.get("code")).toBeTruthy()
})

test("a consent request whose signed parameters were changed is refused", async ({ page }) => {
  // Someone who has not consented yet: the provider skips the screen for a returning member.
  await signIn(page, tenor)
  await page.goto(authorizePath())
  await expect(page).toHaveURL(/\/oauth\/consent\?/)

  const tampered = new URL(page.url())
  tampered.searchParams.set("scope", "openid profile email")
  await page.goto(tampered.toString())

  await expect(page.getByRole("alert")).toHaveText(/could not be completed/)
  await expect(page.getByRole("button", { name: "Allow" })).toHaveCount(0)
})
