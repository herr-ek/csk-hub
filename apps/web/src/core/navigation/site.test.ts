import { describe, expect, test } from "bun:test"
import { ROUTES } from "@csk-hub/shared/core/navigation/site"
import { getPostLoginPath, isActiveRoute, loginRedirect, twoFactorPath } from "./navigation-utils"
import { ROUTE_PARENTS, routeTrail } from "./route-hierarchy"

describe("route hierarchy", () => {
  test("a top-level section is its own trail", () => {
    expect(routeTrail("news")).toEqual(["news"])
  })

  test("nested routes list their ancestors from the top", () => {
    expect(routeTrail("newsCompose")).toEqual(["news", "newsCompose"])
    expect(routeTrail("adminCommittees")).toEqual(["admin", "adminCommittees"])
    expect(routeTrail("adminChoirPositions")).toEqual(["admin", "adminChoirPositions"])
  })

  test("every parent is a known route", () => {
    for (const parent of Object.values(ROUTE_PARENTS)) {
      expect(Object.keys(ROUTES)).toContain(parent)
    }
  })
})

describe("active route", () => {
  test("matches the page and its descendants", () => {
    expect(isActiveRoute("/news", "/news")).toBe(true)
    expect(isActiveRoute("/news/abc", "/news")).toBe(true)
    expect(isActiveRoute("/newsletter", "/news")).toBe(false)
  })

  test("home only matches itself", () => {
    expect(isActiveRoute("/", "/")).toBe(true)
    expect(isActiveRoute("/news", "/")).toBe(false)
  })

  test("ignores the internal locale segment", () => {
    expect(isActiveRoute("/sv/admin/users", "/admin")).toBe(true)
    expect(isActiveRoute("/en", "/")).toBe(true)
  })
})

describe("site navigation", () => {
  test("uses a safe requested destination after sign-in", () => {
    expect(getPostLoginPath("user", "/account?tab=password")).toBe("/account?tab=password")
  })

  test("falls back when the requested destination is external", () => {
    expect(getPostLoginPath("user", "https://example.com/steal-session")).toBe("/")
  })

  test("sends admins with several roles to the admin area", () => {
    expect(getPostLoginPath("user,admin")).toBe("/admin")
  })

  test("preserves a safe destination through the two-factor step", () => {
    expect(twoFactorPath(["totp", "otp"], "/account?tab=password")).toBe(
      "/two-factor?methods=totp%2Cotp&returnTo=%2Faccount%3Ftab%3Dpassword"
    )
  })

  test("sends a signed-out caller to sign-in with the page to come back to", () => {
    expect(loginRedirect("/events?when=past").options).toMatchObject({
      to: "/login",
      search: { returnTo: "/events?when=past" }
    })
  })

  test("does not include an unsafe destination in login URLs", () => {
    expect(loginRedirect("https://example.com/steal-session").options.search).toEqual({ returnTo: undefined })
    expect(twoFactorPath(["totp"], "https://example.com/steal-session")).toBe("/two-factor?methods=totp")
  })

  test("rejects control characters that URL parsing could treat as separators", () => {
    for (const control of ["\t", "\n", "\r"]) {
      const returnTo = `/${control}/example.com`
      expect(getPostLoginPath("user", returnTo)).toBe("/")
      expect(loginRedirect(returnTo).options.search).toEqual({ returnTo: undefined })
      expect(twoFactorPath(["totp"], returnTo)).toBe("/two-factor?methods=totp")
    }
  })

  test("revalidates a decoded returnTo across the login and two-factor flow", () => {
    const loginQuery = new URLSearchParams("returnTo=%2F%09%2Fexample.com")
    const decodedLoginReturnTo = loginQuery.get("returnTo") ?? undefined
    const twoFactorUrl = twoFactorPath(["totp"], decodedLoginReturnTo)
    const twoFactorQuery = new URL(twoFactorUrl, "http://csk-hub.local").searchParams
    const decodedTwoFactorReturnTo = twoFactorQuery.get("returnTo") ?? undefined

    expect(twoFactorQuery.has("returnTo")).toBe(false)
    expect(getPostLoginPath("user", decodedTwoFactorReturnTo)).toBe("/")
  })
})
