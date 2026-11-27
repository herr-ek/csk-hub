import { GroupType, PositionCode } from "@csk-hub/shared/core/org-structure"
import { VOICE_DIVISIONS, type VoiceDivision } from "@csk-hub/shared/features/voice/model"
import { VOICES } from "@csk-hub/shared/shared/enum-values"
import { createRoute, z } from "@hono/zod-openapi"
import type { Context } from "hono"
import { type ApiEnv, apiError, createRouter, errorResponses, jsonBody, jsonResponse } from "@/core/http"
import { findDirectConversation } from "@/features/messaging/reading"
import { type GroupLabelParts, listGroupLabelParts } from "@/features/org-structure"
import { getOwnVoiceCapabilities, saveOwnVoiceCapabilities } from "../edit-profile/service"
import {
  DIRECTORY_PAGE_SIZE,
  getMemberProfile,
  InactiveViewerError,
  listMemberDirectory,
  type MemberDatabase
} from "../service"

const VoiceDivisionSchema = z.enum(VOICE_DIVISIONS as [VoiceDivision, ...VoiceDivision[]])

const DirectoryMemberSchema = z
  .object({
    id: z.string(),
    name: z.string(),
    username: z.string().nullable(),
    image: z.string().nullable(),
    choirs: z.array(
      z.object({
        id: z.string(),
        name: z.string(),
        section: z.string().nullable().openapi({ description: "The member's current Section in this Choir." })
      })
    )
  })
  .openapi("DirectoryMember")

const MemberDirectorySchema = z
  .object({
    query: z.string().openapi({ description: "The trimmed search that was applied." }),
    page: z.number().int().openapi({ description: "The page served, clamped to the last page." }),
    totalPages: z.number().int(),
    total: z.number().int(),
    items: z.array(DirectoryMemberSchema)
  })
  .openapi("MemberDirectory")

const GroupLabelSchema = z
  .object({
    type: z.enum(GroupType),
    name: z.string().nullable(),
    organisationYear: z.number().int().nullable(),
    choirName: z.string().nullable(),
    sectionVoice: z.enum(VOICES).nullable()
  })
  .openapi("GroupLabel", {
    description:
      "What a client needs to name a Group in its own locale: annual Groups are named by type and year, Sections by Choir and Section Voice."
  })

const LabelledGroupSchema = z.object({ groupId: z.string(), label: GroupLabelSchema })

const MemberGroupFields = LabelledGroupSchema.extend({
  active: z.boolean(),
  startDate: z.string().openapi({ format: "date" }),
  voice: VoiceDivisionSchema.nullable().openapi({ description: "The singer's assigned Voice in this Section." }),
  positions: z.array(z.object({ id: z.string(), positionCode: z.enum(PositionCode).nullable(), name: z.string() }))
})
const MemberGroupSchema = MemberGroupFields.openapi("MemberGroup")

const MemberProfileSchema = z
  .object({
    id: z.string(),
    name: z.string(),
    username: z.string().nullable(),
    image: z.string().nullable(),
    email: z.string().nullable().openapi({ description: "Present only when the caller may read it." }),
    isOwn: z.boolean(),
    capabilities: z.array(VoiceDivisionSchema).openapi({ description: "Self-reported voices the member can sing." }),
    choirs: z.array(MemberGroupFields.extend({ section: MemberGroupFields.nullable() })),
    groups: z.array(MemberGroupSchema).openapi({ description: "Current Groups outside any Choir." }),
    positions: z.array(
      z.object({
        id: z.string().openapi({ description: "The appointment's ID." }),
        positionCode: z.enum(PositionCode).nullable(),
        name: z.string(),
        context: LabelledGroupSchema,
        groups: z
          .array(LabelledGroupSchema)
          .openapi({ description: "The member's current Groups the appointment spans." })
      })
    )
  })
  .openapi("MemberProfile")

const MemberProfileViewSchema = z
  .object({
    profile: MemberProfileSchema,
    permissions: z
      .object({
        canEdit: z.boolean(),
        canReadEmail: z.boolean(),
        canMessage: z.boolean().openapi({ description: "Whether the caller may message this member." })
      })
      .openapi({ description: "UI hints for the current User; every operation re-checks authority." }),
    messageConversationId: z
      .string()
      .nullable()
      .openapi({ description: "The existing Direct Conversation with this member, if any." })
  })
  .openapi("MemberProfileView")

const ProfileEditorSchema = z.object({ voices: z.array(VoiceDivisionSchema) }).openapi("ProfileEditor")

const memberPath = z.object({ memberId: z.string() })

const routes = {
  listMembers: createRoute({
    method: "get",
    path: "/members",
    operationId: "listMembers",
    summary: "Other active members, searched by name or username.",
    description: `Numbered pages of ${DIRECTORY_PAGE_SIZE}, ordered by name, because the directory shows page numbers and a member count.`,
    tags: ["members"],
    request: {
      query: z.object({
        query: z.string().max(200).optional(),
        page: z.coerce.number().int().optional().openapi({ type: "integer" })
      })
    },
    responses: {
      200: jsonResponse("One directory page.", MemberDirectorySchema),
      400: errorResponses[400],
      401: errorResponses[401]
    }
  }),
  getMemberProfile: createRoute({
    method: "get",
    path: "/members/{memberId}",
    operationId: "getMemberProfile",
    summary: "An active member's profile with the caller's permissions on it.",
    tags: ["members"],
    request: { params: memberPath },
    responses: {
      200: jsonResponse("The profile.", MemberProfileViewSchema),
      401: errorResponses[401],
      404: errorResponses[404]
    }
  }),
  getProfileEditor: createRoute({
    method: "get",
    path: "/members/{memberId}/profile",
    operationId: "getProfileEditor",
    summary: "The editable profile details of a member whose profile the caller may edit: only their own.",
    tags: ["members"],
    request: { params: memberPath },
    responses: {
      200: jsonResponse("The editable details.", ProfileEditorSchema),
      401: errorResponses[401],
      403: errorResponses[403],
      404: errorResponses[404]
    }
  }),
  updateProfile: createRoute({
    method: "put",
    path: "/members/{memberId}/profile",
    operationId: "updateProfile",
    summary: "Replaces the voices a member can sing. Only the member themself may.",
    tags: ["members"],
    request: {
      params: memberPath,
      ...jsonBody(
        z.object({ voices: z.array(VoiceDivisionSchema).max(VOICE_DIVISIONS.length) }).openapi("ProfileUpdate")
      )
    },
    responses: {
      200: jsonResponse("The saved details.", ProfileEditorSchema),
      400: errorResponses[400],
      401: errorResponses[401],
      403: errorResponses[403],
      404: errorResponses[404]
    }
  })
}

async function viewer(c: Context<ApiEnv>) {
  const { authorization } = await c.var.resolveRequest()
  return { authorization, actor: authorization.requirePermission({ action: "app.access" }) }
}

type Profile = NonNullable<Awaited<ReturnType<typeof getMemberProfile>>>

async function presentProfile(database: MemberDatabase, profile: Profile) {
  const ids = new Set<string>()
  for (const choir of profile.choirs) {
    ids.add(choir.groupId)
    if (choir.section) ids.add(choir.section.groupId)
  }
  for (const group of profile.groups) ids.add(group.groupId)
  for (const position of profile.positions) {
    ids.add(position.contextGroupId)
    for (const group of position.groups) ids.add(group.id)
  }
  const labels = await listGroupLabelParts(database, [...ids])
  const labelled = (groupId: string) => ({ groupId, label: labels.get(groupId) as GroupLabelParts })
  const group = (item: Profile["groups"][number]) => ({
    ...labelled(item.groupId),
    active: item.active,
    startDate: item.startDate,
    voice: item.voice,
    positions: item.positions.map(({ id, positionCode, name }) => ({ id, positionCode, name }))
  })
  return {
    id: profile.id,
    name: profile.name,
    username: profile.username,
    image: profile.image,
    email: profile.email,
    isOwn: profile.isOwn,
    capabilities: profile.capabilities,
    choirs: profile.choirs.map((choir) => ({ ...group(choir), section: choir.section ? group(choir.section) : null })),
    groups: profile.groups.map(group),
    positions: profile.positions.map((position) => ({
      id: position.id,
      positionCode: position.positionCode,
      name: position.name,
      context: labelled(position.contextGroupId),
      groups: position.groups.map((item) => labelled(item.id))
    }))
  }
}

/** Facts for the `member.*` policies, or null when the member is unknown or inactive. */
async function memberFacts(database: MemberDatabase, viewerId: string, memberId: string) {
  const profile = await getMemberProfile(database, viewerId, memberId)
  return profile ? { profile, context: { member: { id: profile.id, banned: profile.banned } } } : null
}

/** Member directory, profiles and own-profile editing, mounted under `/api/v1`. */
export const membersRouter = createRouter()
  .openapi(routes.listMembers, async (c) => {
    const { actor } = await viewer(c)
    const { members, ...page } = await listMemberDirectory(c.var.database, actor.userId, c.req.valid("query"))
    return c.json({ ...page, items: members }, 200)
  })
  .openapi(routes.getMemberProfile, async (c) => {
    const { authorization, actor } = await viewer(c)
    const { memberId } = c.req.valid("param")
    const facts = await memberFacts(c.var.database, actor.userId, memberId)
    if (!facts || !authorization.can({ action: "member.read", context: facts.context }))
      return c.json({ code: "NOT_FOUND" as const }, 404)
    const canReadEmail = authorization.can({ action: "member.readEmail", context: facts.context })
    const canMessage = memberId !== actor.userId
    const profile = await presentProfile(c.var.database, facts.profile)
    return c.json(
      {
        profile: { ...profile, email: canReadEmail ? facts.profile.email : null },
        permissions: {
          canEdit: authorization.can({ action: "member.editProfile", context: facts.context }),
          canReadEmail,
          canMessage
        },
        messageConversationId: canMessage ? await findDirectConversation(c.var.database, actor.userId, memberId) : null
      },
      200
    )
  })
  .openapi(routes.getProfileEditor, async (c) => {
    const { authorization, actor } = await viewer(c)
    const facts = await memberFacts(c.var.database, actor.userId, c.req.valid("param").memberId)
    if (!facts) return c.json({ code: "NOT_FOUND" as const }, 404)
    authorization.requirePermission({ action: "member.editProfile", context: facts.context })
    return c.json({ voices: await getOwnVoiceCapabilities(c.var.database, actor.userId) }, 200)
  })
  .openapi(routes.updateProfile, async (c) => {
    const { authorization, actor } = await viewer(c)
    const facts = await memberFacts(c.var.database, actor.userId, c.req.valid("param").memberId)
    if (!facts) return c.json({ code: "NOT_FOUND" as const }, 404)
    authorization.requirePermission({ action: "member.editProfile", context: facts.context })
    const result = await saveOwnVoiceCapabilities(c.var.database, actor, c.req.valid("json").voices, async (request) =>
      authorization.requirePermission(request)
    )
    if (result.status === "success") return c.json({ voices: result.voices }, 200)
    if (result.status === "error" && result.error === "inactive-user")
      return c.json({ code: "UNAUTHENTICATED" as const }, 401)
    return c.json({ code: "VALIDATION_FAILED" as const, issues: [{ path: ["voices"], code: "invalid_value" }] }, 400)
  })

membersRouter.onError((error, c) => {
  // A caller deactivated between authentication and the read counts as signed out, as on the next request.
  if (error instanceof InactiveViewerError) return apiError(c, 401, "UNAUTHENTICATED")
  throw error
})
