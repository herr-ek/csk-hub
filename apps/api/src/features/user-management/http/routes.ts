import { addUserSchema } from "@csk-hub/shared/features/user-management/add/schemas"
import { MAX_IMPORT_USERS } from "@csk-hub/shared/features/user-management/import/schemas"
import { USER_COMMAND_VIOLATIONS } from "@csk-hub/shared/features/user-management/violations"
import { accessRoleNames } from "@csk-hub/shared/shared/roles"
import { createRoute, z } from "@hono/zod-openapi"
import type { Context } from "hono"
import { createMiddleware } from "hono/factory"
import {
  commandResponses,
  createRouter,
  domainError,
  domainErrorResponse,
  errorResponses,
  instant,
  jsonBody,
  jsonResponse,
  type MemberEnv,
  requireMember
} from "@/core/http"
import {
  activateUserCommand,
  changeUserRoleCommand,
  deactivateUserCommand,
  eraseUserCommand,
  resendInvitationCommand,
  type UserAdministration,
  type UserCommandResult
} from "../commands"
import { findExistingEmails, inviteUser, inviteUsers } from "../invite-user"
import { listUsers } from "../service"

type UsersEnv = { Variables: MemberEnv["Variables"] & { administration: UserAdministration } }

const AdministeredUserSchema = z
  .object({
    id: z.string(),
    name: z.string(),
    username: z.string().nullable(),
    email: z.string(),
    emailVerified: z.boolean(),
    hasPassword: z.boolean().openapi({ description: "False until the User completes activation." }),
    role: z.string().nullable(),
    inactive: z.boolean().nullable(),
    createdAt: instant()
  })
  .openapi("AdministeredUser")

const InvitedRowSchema = z.object({ row: z.int(), name: z.string(), email: z.string() }).openapi("ImportedUserRow")

const readFailures = { 401: errorResponses[401], 403: errorResponses[403] }

const userNotFound = jsonResponse(
  "No such User.",
  z.object({ code: z.literal("USER_NOT_FOUND") }).openapi("UserNotFound")
)
const unavailable = jsonResponse(
  "The change could not be made; nothing says whether trying again will help.",
  z.object({ code: z.literal("UNAVAILABLE") }).openapi("UserAdministrationUnavailable")
)

const commandFailures = {
  ...commandResponses("Done."),
  404: userNotFound,
  409: domainErrorResponse("UserCommandViolation", USER_COMMAND_VIOLATIONS),
  500: unavailable
}

const userParams = z.object({ userId: z.string().min(1) })

function command(path: string, operationId: string, summary: string) {
  return createRoute({
    method: "post",
    path: `/users/{userId}/${path}`,
    operationId,
    summary,
    tags: ["users"],
    request: { params: userParams },
    responses: commandFailures
  })
}

const routes = {
  listUsers: createRoute({
    method: "get",
    path: "/users",
    operationId: "listUsers",
    summary: "Every User with their activation and status, by name. Admins only.",
    tags: ["users"],
    responses: {
      200: jsonResponse("Users.", z.object({ items: z.array(AdministeredUserSchema) }).openapi("AdministeredUsers")),
      ...readFailures
    }
  }),
  inviteUser: createRoute({
    method: "post",
    path: "/users",
    operationId: "inviteUser",
    summary: "Creates a User without a password and emails the magic link that activates them. Admins only.",
    tags: ["users"],
    request: jsonBody(addUserSchema.openapi("UserInvitation")),
    responses: {
      201: jsonResponse(
        "Created. `email-failed` means the User exists but the invitation email could not be sent.",
        z.object({ id: z.string(), delivery: z.enum(["sent", "email-failed"]) }).openapi("InvitedUser")
      ),
      400: errorResponses[400],
      ...readFailures,
      409: jsonResponse(
        "A User already has this email.",
        z.object({ code: z.literal("EMAIL_EXISTS") }).openapi("EmailExists")
      ),
      500: unavailable
    }
  }),
  findExistingUserEmails: createRoute({
    method: "post",
    path: "/users/existing-emails",
    operationId: "findExistingUserEmails",
    summary: "Which of these emails already belong to a User, for reviewing an import. Admins only.",
    description: "A read sent as POST so the emails stay out of URLs and logs.",
    tags: ["users"],
    request: jsonBody(
      z.object({ emails: z.array(z.string().max(320)).max(MAX_IMPORT_USERS * 2) }).openapi("ExistingUserEmailsQuery")
    ),
    responses: {
      200: jsonResponse(
        "The taken emails, in lower case.",
        z.object({ emails: z.array(z.string()) }).openapi("ExistingUserEmails")
      ),
      400: errorResponses[400],
      ...readFailures
    }
  }),
  importUsers: createRoute({
    method: "post",
    path: "/users/import",
    operationId: "importUsers",
    summary: "Invites the reviewed rows of an import, reporting each row's outcome. Admins only.",
    tags: ["users"],
    request: jsonBody(
      z
        .object({
          users: z
            .array(addUserSchema.extend({ row: z.int().positive() }))
            .min(1)
            .max(MAX_IMPORT_USERS)
        })
        .openapi("UserImport")
    ),
    responses: {
      200: jsonResponse(
        "Each row's outcome.",
        z
          .object({
            created: z.array(InvitedRowSchema),
            emailFailed: z.array(InvitedRowSchema),
            failed: z.array(z.object({ row: z.int(), error: z.enum(["EMAIL_EXISTS", "UNAVAILABLE"]) }))
          })
          .openapi("UserImportResult")
      ),
      400: errorResponses[400],
      ...readFailures
    }
  }),
  activateUser: command("activate", "activateUser", "Reactivates an inactive User. Admins only."),
  deactivateUser: command(
    "deactivate",
    "deactivateUser",
    "Deactivates a User and ends their sessions. Never the caller or the last active Admin."
  ),
  eraseUser: createRoute({
    method: "post",
    path: "/users/{userId}/erase",
    operationId: "eraseUser",
    summary: "Erases an inactive User. The confirmation must read `delete <name>`.",
    tags: ["users"],
    request: {
      params: userParams,
      ...jsonBody(z.object({ confirmation: z.string().optional() }).openapi("UserErasure"))
    },
    responses: commandFailures
  }),
  resendInvitation: command(
    "invitation",
    "resendInvitation",
    "Sends a new activation link to a User who has not activated."
  ),
  changeUserRoles: createRoute({
    method: "post",
    path: "/users/{userId}/roles",
    operationId: "changeUserRoles",
    summary: "Sets a User's roles; every User keeps `user`. Never the caller, and never demotes the last active Admin.",
    tags: ["users"],
    request: {
      params: userParams,
      ...jsonBody(z.object({ roles: z.array(z.enum(accessRoleNames)).min(1) }).openapi("UserRoles"))
    },
    responses: commandFailures
  })
}

/** Admits only those who may administer Users, before their input is read. Runs after `requireMember`. */
const userAdministrator = createMiddleware<UsersEnv>(async (c, next) => {
  const actor = c.var.authorization.requirePermission({ action: "user.administer" })
  c.set("administration", {
    database: c.var.services.database,
    authApi: c.var.services.auth.api,
    headers: c.req.raw.headers,
    actorId: actor.userId
  })
  await next()
})

function answer(c: Context<UsersEnv>, result: UserCommandResult) {
  if (result.ok) return c.body(null, 204)
  if (result.error === "user-not-found") return c.json({ code: "USER_NOT_FOUND" as const }, 404)
  if (result.error === "unavailable") return c.json({ code: "UNAVAILABLE" as const }, 500)
  return domainError(c, result.error)
}

/** User administration, mounted under `/api/v1`. */
export const usersRouter = createRouter<UsersEnv>()

usersRouter.use("/users/*", requireMember, userAdministrator)

usersRouter.openapi(routes.listUsers, async (c) => {
  const users = await listUsers(c.var.administration.database)
  return c.json(
    {
      items: users.map((item) => ({
        ...item,
        hasPassword: Boolean(item.hasPassword),
        createdAt: item.createdAt.toISOString()
      }))
    },
    200
  )
})

usersRouter.openapi(routes.inviteUser, async (c) => {
  const result = await inviteUser(c.var.administration, c.req.valid("json"))
  if (result.kind === "already-exists") return c.json({ code: "EMAIL_EXISTS" as const }, 409)
  if (result.kind === "creation-failed") return c.json({ code: "UNAVAILABLE" as const }, 500)
  return c.json({ id: result.id, delivery: result.kind }, 201)
})

usersRouter.openapi(routes.findExistingUserEmails, async (c) => {
  const emails = await findExistingEmails(c.var.administration.database, c.req.valid("json").emails)
  return c.json({ emails }, 200)
})

usersRouter.openapi(routes.importUsers, async (c) => {
  const rows = c.req.valid("json").users
  const results = await inviteUsers(c.var.administration, rows)
  const created: z.infer<typeof InvitedRowSchema>[] = []
  const emailFailed: z.infer<typeof InvitedRowSchema>[] = []
  const failed: { row: number; error: "EMAIL_EXISTS" | "UNAVAILABLE" }[] = []
  for (const [index, result] of results.entries()) {
    const { row, name, email } = rows[index]
    if (result.kind === "sent") created.push({ row, name, email })
    else if (result.kind === "email-failed") emailFailed.push({ row, name, email })
    else failed.push({ row, error: result.kind === "already-exists" ? "EMAIL_EXISTS" : "UNAVAILABLE" })
  }
  return c.json({ created, emailFailed, failed }, 200)
})

usersRouter.openapi(routes.activateUser, async (c) =>
  answer(c, await activateUserCommand(c.var.administration, c.req.valid("param").userId))
)

usersRouter.openapi(routes.deactivateUser, async (c) =>
  answer(c, await deactivateUserCommand(c.var.administration, c.req.valid("param").userId))
)

usersRouter.openapi(routes.eraseUser, async (c) => {
  const { userId } = c.req.valid("param")
  const { confirmation } = c.req.valid("json")
  return answer(c, await eraseUserCommand(c.var.administration, { userId, confirmation }))
})

usersRouter.openapi(routes.resendInvitation, async (c) =>
  answer(c, await resendInvitationCommand(c.var.administration, c.req.valid("param").userId))
)

usersRouter.openapi(routes.changeUserRoles, async (c) => {
  const { userId } = c.req.valid("param")
  const { roles } = c.req.valid("json")
  return answer(c, await changeUserRoleCommand(c.var.administration, { userId, roles }))
})
