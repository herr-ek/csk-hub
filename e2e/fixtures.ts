/**
 * Where the journeys run in dev mode: Vite on E2E_PORT, the API beside it on E2E_API_PORT. They
 * default to ports of their own, so the journeys run beside `bun run dev` (3100 and 3101).
 */
export const E2E_PORT = Number(process.env.E2E_PORT ?? 3200)
export const E2E_API_PORT = Number(process.env.E2E_API_PORT ?? E2E_PORT + 1)
export const E2E_PASSWORD = "journey-test-password"

/** The origin the journeys open: the local Compose stack with `--stack`, otherwise the Vite dev server. */
export const E2E_ORIGIN = process.env.E2E_BASE_URL ?? `http://localhost:${E2E_PORT}`

/** Where the journeys' OIDC client receives its answer. The browser never reaches it: journeys intercept it. */
export const E2E_OIDC_REDIRECT_URI = "https://oidc-client.example.test/callback"

export type E2EUser = { id: string; email: string; name: string; username: string }

/** Users and clients seeded by `e2e/run.ts` into the journey database. */
export type E2EFixtures = {
  /** An ordinary member. */
  alto: E2EUser
  /** Another ordinary member. */
  tenor: E2EUser
  /** An Admin. */
  admin: E2EUser
  /** A member with an authenticator app as their second factor. */
  secure: E2EUser & { totpSecret: string }
  /** A member whose journeys save their locale. Do not sign in as them elsewhere. */
  changer: E2EUser
  /** A member whose journeys reset their password. Do not sign in as them elsewhere. */
  forgetful: E2EUser
  /** A member whose journey deactivates them. Do not sign in as them elsewhere. */
  leaving: E2EUser
  /** A member deactivated while their session survives. Do not sign in as them elsewhere. */
  stranded: E2EUser
  /** A member whose settings journey saves their locale. Do not sign in as them elsewhere. */
  polyglot: E2EUser
  /** A member whose settings journeys change sign-in methods, sessions and push bindings. */
  keyholder: E2EUser
  /** An invited member who has not set a password yet. Activation journeys use them once. */
  invitee: E2EUser
  /** A member who sends in the messaging journeys, so only they change these two members' unread counts. */
  writer: E2EUser
  /** The member who reads and answers `writer`. */
  reader: E2EUser
  /** A member who writes Posts in the News journeys, as themself and as a Group they lead. */
  author: E2EUser
  /** A member of the Posts journeys' audience, so only those journeys change their News badge. */
  listener: E2EUser
  /** A member who organises Events for a gig group in the Events journeys. */
  organiser: E2EUser
  /** A member of the Events journeys' audience, who answers their Events. */
  singer: E2EUser
  /** A Hub OIDC client for the authorization-code flow, registered by `admin`. */
  oidcClient: { clientId: string; name: string }
}
