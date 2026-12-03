import { describe, expect, test } from "bun:test"
import { isLocalDatabase, secureConnection } from "./tls"

describe("isLocalDatabase", () => {
  test.each(["localhost", "127.0.0.1", "[::1]"])("treats %s as local", (host) => {
    expect(isLocalDatabase(`postgresql://u:p@${host}:5432/csk`)).toBe(true)
  })

  // `pg` dials these parameters instead of the host the URL appears to name.
  test.each(["host=db.invalid", "hostaddr=192.0.2.1"])("is not fooled by a %s parameter", (parameter) => {
    expect(isLocalDatabase(`postgresql://u:p@localhost:5432/csk?${parameter}`)).toBe(false)
  })

  test("a disabled sslmode does not make a database local", () => {
    expect(isLocalDatabase("postgresql://csk_hub:secret@db:5432/csk_hub?sslmode=disable")).toBe(false)
  })
})

describe("secureConnection", () => {
  test("dials a local database without TLS", () => {
    expect(secureConnection("postgresql://csk_hub:csk_hub@localhost:5433/csk_hub")).toEqual({
      connectionString: "postgresql://csk_hub:csk_hub@localhost:5433/csk_hub"
    })
  })

  test("verifies a remote database against the committed CA, whatever sslmode asks for", () => {
    const { connectionString, ssl } = secureConnection("postgresql://u:p@db.invalid:5432/csk?sslmode=require")
    expect(connectionString).toBe("postgresql://u:p@db.invalid:5432/csk")
    expect(ssl?.rejectUnauthorized).toBe(true)
    expect(ssl?.ca).toContain("BEGIN CERTIFICATE")
  })

  test("dials a private-network database in plain text only when the URL says sslmode=disable", () => {
    expect(secureConnection("postgresql://csk_hub:secret@db:5432/csk_hub?sslmode=disable")).toEqual({
      connectionString: "postgresql://csk_hub:secret@db:5432/csk_hub"
    })
  })
})
