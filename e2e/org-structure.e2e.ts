import { randomUUID } from "node:crypto"
import { type Browser, expect, type Page, test } from "@playwright/test"
import { fixtures, primaryNavigation, signIn, sql } from "./support"

const { admin, alto } = fixtures

// Sign-in is rate limited in the stack, so the journeys share the Admin's one signed-in page.
test.describe.configure({ mode: "serial" })

// A Choir and a person of this run's own, so a stack that ran the journeys before holds none of the same name.
const run = Date.now().toString(36)
const choirName = `OJ${run}`
const personName = `Placed Pia ${run}`

let administering: Page

async function signedInPage(browser: Browser, user: { email: string }) {
  const page = await (await browser.newContext()).newPage()
  await signIn(page, user)
  return page
}

async function choose(page: Page, label: string, option: string) {
  await page.getByRole("combobox", { name: label, exact: true }).click()
  await page.getByRole("option", { name: option, exact: true }).click()
}

/** The Organisational year that starts next, as the year stepper labels it: 27/28. */
function nextYearLabel() {
  const today = new Date()
  const current = today.getUTCMonth() >= 6 ? today.getUTCFullYear() : today.getUTCFullYear() - 1
  const next = current + 1
  return `${String(next).slice(-2)}/${String(next + 1).slice(-2)}`
}

test.beforeAll(async ({ browser }) => {
  // A Choir that sings in divisions, as MK and DK do, and someone who sings nowhere yet.
  const choir = await sql(`insert into "group" (name, type) values ($1, 'choir') returning id`, [choirName])
  const choirId = choir.rows[0].id
  await sql(`insert into choir (group_id) values ($1)`, [choirId])
  for (const voice of ["S1", "S2", "A1", "A2"]) {
    const section = await sql(`insert into "group" (type, choir_id) values ('section', $1) returning id`, [choirId])
    await sql(`insert into section (group_id, voice) values ($1, $2)`, [section.rows[0].id, voice])
  }
  await sql(`insert into "user" (id, name, email, email_verified) values ($1, $2, $3, true)`, [
    randomUUID(),
    personName,
    `placed-${run}@example.test`
  ])
  administering = await signedInPage(browser, admin)
})

test.afterAll(async () => {
  await administering.context().close()
})

test("an Admin places a singer in a Choir and changes their Voice", async () => {
  const page = administering
  await page.goto("/admin")
  await page.getByRole("link", { name: /Choirs and voices/ }).click()
  await expect(page.getByRole("heading", { level: 1, name: "Choirs and voices" })).toBeVisible()

  await page.getByRole("searchbox", { name: "Search singers" }).fill(personName)
  await page.getByRole("button", { name: `Place ${personName}` }).click()
  const placing = page.getByRole("dialog", { name: `Place ${personName}` })
  await choose(page, "Choir", choirName)
  await choose(page, "Voice", `${choirName}S1`)
  await placing.getByRole("button", { name: "Place" }).click()
  await expect(placing).toBeHidden()
  await expect(page.getByRole("button", { name: `Place ${personName}` })).toHaveCount(0)

  const column = page.locator('[data-slot="card"]').filter({ has: page.getByText(choirName, { exact: true }) })
  await column.getByRole("button", { name: personName }).click()
  const sheet = page.getByRole("dialog", { name: personName })
  await expect(sheet.getByText(`S1 in ${choirName}S1.`, { exact: false })).toBeVisible()

  await sheet.getByRole("button", { name: "Change Voice" }).click()
  const changing = page.getByRole("dialog", { name: `Change ${personName}'s Voice` })
  await choose(page, "Voice", `${choirName}S2`)
  await expect(changing.getByText(`Moves to ${choirName}S2.`)).toBeVisible()
  await changing.getByRole("button", { name: "Change Voice" }).click()
  await expect(changing).toBeHidden()
  await expect(sheet.getByText(`S2 in ${choirName}S2.`, { exact: false })).toBeVisible()
})

test("an Admin fills a Board Position for next year and leaves it vacant again", async () => {
  const page = administering
  await page.goto("/admin")
  await page.getByRole("link", { name: /^Board/ }).click()
  await expect(page.getByRole("heading", { level: 1, name: "Board" })).toBeVisible()
  await page.getByRole("link", { name: "Next year" }).click()
  const year = nextYearLabel()
  await expect(page.getByText(`${year} · next`)).toBeVisible()

  const position = `Treasurer · ${year}`
  await page.getByRole("button", { name: `Fill: ${position}` }).click()
  const filling = page.getByRole("dialog", { name: position })
  await filling.getByRole("searchbox", { name: "Person" }).fill(personName)
  await filling.getByRole("radio", { name: new RegExp(personName) }).check()
  await filling.getByRole("button", { name: "Plan" }).click()
  await expect(filling).toBeHidden()

  const card = page.locator('[data-slot="card"]').filter({ hasText: "Treasurer" })
  await expect(card.getByText(personName)).toBeVisible()
  await expect(card.getByText("Planned")).toBeVisible()

  await card.getByRole("button", { name: "Remove" }).click()
  const removing = page.getByRole("dialog", { name: `Remove ${personName} from ${position}?` })
  await removing.getByRole("button", { name: "Remove" }).click()
  await expect(removing).toBeHidden()
  await expect(card.getByText("Vacant")).toBeVisible()
  await expect(card.getByText(personName)).toHaveCount(0)
})

test("an Admin sees each Choir's Positions, this year's and next, and the Section parents", async () => {
  const page = administering
  await page.goto("/admin")
  await page.getByRole("link", { name: /Choir Positions/ }).click()
  await expect(page.getByRole("heading", { level: 1, name: "Choir Positions" })).toBeVisible()
  const card = page.locator('[data-slot="card"]').filter({ has: page.getByText(choirName, { exact: true }) })
  await expect(card.getByRole("button", { name: `Fill: Conductor, ${choirName}` })).toBeVisible()
  await expect(card.getByText(new RegExp(`Choir Concertmaster · ${nextYearLabel()}`))).toBeVisible()
  await expect(page.getByRole("heading", { level: 2, name: "Föräldramötet" })).toBeVisible()
  await expect(page.getByText(`${choirName}S2`, { exact: true })).toBeVisible()
})

test("a member who is not an Admin is refused the organisation pages", async ({ page }) => {
  await signIn(page, alto)
  // The refusal is an expected outcome, not a failure the router reports.
  const reported: string[] = []
  page.on("console", (message) => {
    if (message.type() === "error" || message.type() === "warning") reported.push(message.text())
  })
  for (const path of ["/admin", "/admin/choirs", "/admin/board", "/admin/choir-positions"]) {
    await page.goto(path)
    await expect(page.getByRole("heading", { level: 1, name: "No access" })).toBeVisible()
    await expect(primaryNavigation(page)).toBeVisible()
  }
  expect(reported.filter((text) => /route match|ForbiddenError|error boundary/i.test(text))).toEqual([])
})
