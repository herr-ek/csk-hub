import {
  POST_TITLE_MAX_LENGTH,
  postTargetsSchema,
  postTargetValuesSchema
} from "@csk-hub/shared/features/posts/compose/schemas"
import { postDocument } from "@csk-hub/shared/features/posts/post-document"
import { VOICE_FAMILIES } from "@csk-hub/shared/features/voice/model"
import { validationMessageIds } from "@csk-hub/shared/shared/schemas"
import { createRoute, z } from "@hono/zod-openapi"
import type { Context } from "hono"
import { createAuthorization } from "@/core/authz/authorization"
import {
  type ApiEnv,
  CursorQuerySchema,
  createRouter,
  cursorPage,
  domainError,
  domainErrorResponse,
  errorResponses,
  instant,
  jsonBody,
  jsonResponse
} from "@/core/http"
import { GroupLabelSchema, NullableGroupLabelSchema } from "@/features/org-structure"
import type { PostAccess } from "../access"
import {
  createPostCommand,
  discardDraftCommand,
  editPublishedPostCommand,
  type PostWriteResult,
  saveDraftCommand,
  unpublishPostCommand
} from "../compose/commands"
import type { PostContent } from "../lifecycle"
import {
  decodeNewsFeedCursor,
  getEditablePost,
  getPostComposeOptions,
  getPublishedPost,
  listLatestPosts,
  listNewsFeed,
  listOwnDrafts,
  NEWS_FEED_PAGE_SIZE,
  type NewsFeedEntry
} from "../service"
import { countUnreadPosts, listUnreadPostIds, markPostRead, nextUnreadPostChangeAt } from "../unread/service"

const RichTextDocumentSchema = z.record(z.string(), z.unknown()).openapi("RichTextDocument", {
  description: "The editor's document (ProseMirror JSON), restricted to what a Post body may contain."
})

const VoiceFamilySchema = z.enum(VOICE_FAMILIES)

const AudienceTargetSchema = z
  .object({ groupId: z.string().nullable(), voiceFamily: VoiceFamilySchema.nullable() })
  .openapi("PostAudienceTarget", {
    description: "Group and Voice family must both match; null matches any. Targets combine with OR."
  })

const PublishedPostFields = {
  id: z.string(),
  title: z.string(),
  authorName: z
    .string()
    .nullable()
    .openapi({ description: "Null when the reader may not see who wrote a Group Post, or after Erasure." }),
  showAuthor: z.boolean(),
  publisher: NullableGroupLabelSchema.openapi({ description: "The publishing Group; null for a personal Post." }),
  audienceAll: z.boolean(),
  lastEditorName: z.string().nullable(),
  lastEditorRecorded: z.boolean().openapi({ description: "Whether the byline names the last editor." }),
  publishedAt: instant(),
  editedAt: instant().nullable().openapi({ description: "When the content or audience last changed after publishing." })
}

const ReaderTargetSchema = z
  .object({ group: NullableGroupLabelSchema, voiceFamily: VoiceFamilySchema.nullable() })
  .openapi("PostReaderTarget", { description: "An audience target that matches the reader; null group is all CSK." })

const NewsFeedEntrySchema = z
  .object({
    ...PublishedPostFields,
    targets: z.array(ReaderTargetSchema).openapi({ description: "Only the targets the reader matches." }),
    body: RichTextDocumentSchema
  })
  .openapi("NewsFeedEntry")

const NewsFeedSchema = cursorPage("NewsFeedPage", NewsFeedEntrySchema.extend({ unread: z.boolean() }))
  .extend({ permissions: z.object({ create: z.boolean() }) })
  .openapi("NewsFeed")

const PostPermissionsSchema = z
  .object({
    edit: z.boolean(),
    publish: z.boolean().openapi({ description: "May publish this unpublished Post, or republish a recalled one." }),
    recall: z.boolean().openapi({ description: "May unpublish this published Post." }),
    discard: z.boolean().openapi({ description: "May discard this private Draft for good." })
  })
  .openapi("PostPermissions", { description: "UI hints; every command checks again." })

const PostViewSchema = NewsFeedEntrySchema.extend({
  permissions: PostPermissionsSchema,
  revision: z
    .int()
    .nullable()
    .openapi({ description: "Pass to edit or recall commands; null when the reader may do neither." })
}).openapi("PostView")

const LatestPostsSchema = z
  .object({ items: z.array(z.object(PublishedPostFields)) })
  .openapi("LatestPosts", { description: "Newest first, without bodies or audience targets." })

const OwnDraftsSchema = z
  .object({
    items: z.array(
      z.object({
        id: z.string(),
        title: z.string(),
        savedAt: instant(),
        recalled: z.boolean().openapi({ description: "A Recalled Group Post shared with the Group's representatives." })
      })
    )
  })
  .openapi("OwnDrafts")

const PostUnreadSchema = z
  .object({
    count: z.int().openapi({ description: "Published Posts from the last 30 days the User has not opened." }),
    nextChangeAt: instant()
      .nullable()
      .openapi({ description: "When the count next changes without a write: a publication or a 30-day expiry." })
  })
  .openapi("PostUnread")

const ComposeOptionsSchema = z
  .object({
    groups: z
      .array(z.object({ id: z.string(), active: z.boolean(), label: GroupLabelSchema }))
      .openapi({ description: "Every Group the options mention, unsorted: clients sort by their own label." }),
    publisherIds: z.array(z.string()).openapi({ description: "Groups the caller may publish as." }),
    audiencesByPublisher: z.record(z.string(), z.array(z.string())).openapi({
      description: 'For each publisher id (`""` for personal), the Groups the caller may address.'
    })
  })
  .openapi("PostComposeOptions", { description: "Presentation only; every write validates its address again." })

const EditablePostSchema = z
  .object({
    post: z.object({
      id: z.string(),
      title: z.string(),
      body: RichTextDocumentSchema,
      state: z.enum(["draft", "published"]),
      savedAt: instant(),
      publisherGroupId: z.string().nullable(),
      audienceAll: z.boolean(),
      targets: z.array(AudienceTargetSchema),
      revision: z.int(),
      identityFixed: z.boolean().openapi({ description: "Once published, a Post's publisher never changes." }),
      recalled: z.boolean(),
      permissions: PostPermissionsSchema
    }),
    options: ComposeOptionsSchema
  })
  .openapi("EditablePost")

const PostAddressFields = {
  publisherGroupId: z.uuid().nullable(),
  audienceAll: z.boolean(),
  targets: postTargetValuesSchema.openapi({ description: "Each target names a Group, a Voice family or both." })
}
const PostContentSchema = z.object({
  title: z.string().trim().min(1).max(POST_TITLE_MAX_LENGTH),
  body: RichTextDocumentSchema,
  ...PostAddressFields
})
const revision = z.int().nonnegative().openapi({ description: "The revision the caller loaded." })

const SavedPostSchema = z.object({ id: z.string(), revision: z.int() }).openapi("SavedPost")

const postIdParams = z.object({ postId: z.string() })

const conflictKinds = ["post-changed"] as const

const writeFailures = {
  400: errorResponses[400],
  401: errorResponses[401],
  403: errorResponses[403],
  404: errorResponses[404],
  409: {
    ...domainErrorResponse("PostConflict", conflictKinds),
    description: "`POST_CHANGED`: the Post changed since the caller loaded `revision`; nothing was saved."
  },
  500: { description: "`INTERNAL`: the write failed and nothing was saved.", content: errorResponses[401].content }
}

const routes = {
  listNewsFeed: createRoute({
    method: "get",
    path: "/posts",
    operationId: "listNewsFeed",
    summary: "A page of the News feed, newest first, with the caller's unread marks.",
    description: "With `query`, only Posts whose title or body match it, in web-search syntax.",
    tags: ["posts"],
    request: {
      query: CursorQuerySchema.extend({
        limit: z.coerce.number().int().min(1).max(100).default(NEWS_FEED_PAGE_SIZE),
        query: z.string().trim().max(200).optional()
      })
    },
    responses: {
      200: jsonResponse("The page.", NewsFeedSchema),
      400: errorResponses[400],
      401: errorResponses[401]
    }
  }),
  listLatestPosts: createRoute({
    method: "get",
    path: "/posts/latest",
    operationId: "listLatestPosts",
    summary: "The newest published Posts without their bodies, for overviews.",
    tags: ["posts"],
    request: { query: z.object({ limit: z.coerce.number().int().min(1).max(20).default(3) }) },
    responses: {
      200: jsonResponse("The newest Posts.", LatestPostsSchema),
      400: errorResponses[400],
      401: errorResponses[401]
    }
  }),
  listOwnDrafts: createRoute({
    method: "get",
    path: "/posts/drafts",
    operationId: "listOwnDrafts",
    summary: "The caller's private Drafts and the Recalled Group Posts they manage, most recently saved first.",
    tags: ["posts"],
    responses: { 200: jsonResponse("The unpublished Posts.", OwnDraftsSchema), 401: errorResponses[401] }
  }),
  getPostUnread: createRoute({
    method: "get",
    path: "/posts/unread",
    operationId: "getPostUnread",
    summary: "The caller's unread Post count and when it next changes by itself.",
    tags: ["posts"],
    responses: { 200: jsonResponse("Unread state.", PostUnreadSchema), 401: errorResponses[401] }
  }),
  getPostComposeOptions: createRoute({
    method: "get",
    path: "/posts/compose-options",
    operationId: "getPostComposeOptions",
    summary: "The publishers and audiences the caller may choose for a new Post.",
    tags: ["posts"],
    responses: { 200: jsonResponse("The options.", ComposeOptionsSchema), 401: errorResponses[401] }
  }),
  getPost: createRoute({
    method: "get",
    path: "/posts/{postId}",
    operationId: "getPost",
    summary: "A published Post with the caller's permissions on it.",
    description: "Drafts, Recalled Posts, discarded Posts and Posts outside the caller's audience are 404.",
    tags: ["posts"],
    request: { params: postIdParams },
    responses: { 200: jsonResponse("The Post.", PostViewSchema), 401: errorResponses[401], 404: errorResponses[404] }
  }),
  getEditablePost: createRoute({
    method: "get",
    path: "/posts/{postId}/edit",
    operationId: "getEditablePost",
    summary: "A Post as the caller may edit it, with the publishers and audiences they may choose.",
    description:
      "The caller's own Draft, a Recalled Group Post they manage, or a published Post they may change. Anything else is 404, including another author's Draft to an Admin.",
    tags: ["posts"],
    request: { params: postIdParams },
    responses: {
      200: jsonResponse("The Post.", EditablePostSchema),
      401: errorResponses[401],
      404: errorResponses[404]
    }
  }),
  createPost: createRoute({
    method: "post",
    path: "/posts",
    operationId: "createPost",
    summary: "Writes a new Post, published at once or kept as the caller's Draft.",
    description: "A publish must name an audience: `audienceAll`, or at least one target.",
    tags: ["posts"],
    request: jsonBody(PostContentSchema.extend({ publish: z.boolean() })),
    responses: { 201: jsonResponse("The new Post.", SavedPostSchema), ...writeFailures }
  }),
  saveDraft: createRoute({
    method: "put",
    path: "/posts/{postId}/draft",
    operationId: "saveDraft",
    summary: "Saves an unpublished Post the caller may edit, and publishes it when `publish` is true.",
    tags: ["posts"],
    request: { params: postIdParams, ...jsonBody(PostContentSchema.extend({ publish: z.boolean(), revision })) },
    responses: { 200: jsonResponse("The saved Post.", SavedPostSchema), ...writeFailures }
  }),
  editPublishedPost: createRoute({
    method: "put",
    path: "/posts/{postId}/published",
    operationId: "editPublishedPost",
    summary: "Changes a published Post in place; readers see the change at once.",
    tags: ["posts"],
    request: { params: postIdParams, ...jsonBody(PostContentSchema.extend({ revision })) },
    responses: { 200: jsonResponse("The saved Post.", SavedPostSchema), ...writeFailures }
  }),
  unpublishPost: createRoute({
    method: "post",
    path: "/posts/{postId}/recall",
    operationId: "unpublishPost",
    summary: "Unpublishes a Post: a personal Post goes back to its author's Drafts, a Group Post to its Group.",
    tags: ["posts"],
    request: { params: postIdParams, ...jsonBody(z.object({ revision })) },
    responses: {
      200: jsonResponse(
        "Whose unpublished Posts received it.",
        z
          .object({ id: z.string(), revision: z.int(), unpublishedTo: z.enum(["own", "author", "group"]) })
          .openapi("RecalledPost")
      ),
      ...writeFailures
    }
  }),
  discardDraft: createRoute({
    method: "post",
    path: "/posts/{postId}/discard",
    operationId: "discardDraft",
    summary: "Throws the caller's private Draft away for good. It is hidden, never deleted.",
    tags: ["posts"],
    request: { params: postIdParams, ...jsonBody(z.object({ revision })) },
    responses: { 204: { description: "Discarded." }, ...writeFailures }
  }),
  markPostRead: createRoute({
    method: "post",
    path: "/posts/{postId}/read",
    operationId: "markPostRead",
    summary: "Records that the caller opened a published Post. Idempotent.",
    tags: ["posts"],
    request: { params: postIdParams },
    responses: {
      200: jsonResponse(
        "Whether this was the first time, so a client can skip refreshing unchanged badges.",
        z.object({ changed: z.boolean() }).openapi("PostReadResult")
      ),
      401: errorResponses[401]
    }
  })
}

function iso(date: Date) {
  return date.toISOString()
}

/** Picks the contract's fields, so internal columns never reach a client. */
function publishedFields(entry: Omit<NewsFeedEntry, "body" | "targets">) {
  return {
    id: entry.id,
    title: entry.title,
    authorName: entry.authorName,
    showAuthor: entry.showAuthor,
    publisher: entry.publisher,
    audienceAll: entry.audienceAll,
    lastEditorName: entry.lastEditorName,
    lastEditorRecorded: entry.lastEditorRecorded,
    publishedAt: iso(entry.publishedAt),
    editedAt: entry.editedAt ? iso(entry.editedAt) : null
  }
}

function feedEntry(entry: NewsFeedEntry) {
  return { ...publishedFields(entry), targets: entry.targets, body: entry.body }
}

/**
 * The request's validated actor, and Post access that reloads its status and roles inside each
 * transaction, as the services expect.
 */
async function caller(c: Context<ApiEnv>) {
  const { authorization } = await c.var.resolveRequest()
  const actor = authorization.requirePermission({ action: "app.access" })
  const withAccess: PostAccess = createAuthorization({
    database: c.var.database,
    readSession: async () => ({ user: { id: actor.userId } })
  }).withCurrentRequest
  return { authorization, actor, dependencies: { database: c.var.database, withAccess } }
}

function invalid(c: Context, issues: { path: (string | number)[]; code: string }[]) {
  return c.json({ code: "VALIDATION_FAILED" as const, issues }, 400)
}

/**
 * The validated content of a write, or the 400 explaining why there is none. A publish, and an
 * edit of a published Post, must name an audience; a Draft may have none.
 */
function readContent(c: Context, input: z.infer<typeof PostContentSchema>, audienceRequired: boolean) {
  const body = postDocument.parse(JSON.stringify(input.body))
  const targets = postTargetsSchema.safeParse(input.targets)
  const issues = [
    ...(body ? [] : [{ path: ["body"], code: "invalid_value" }]),
    ...(targets.success
      ? []
      : targets.error.issues.map((issue) => ({
          path: ["targets", ...issue.path.filter((segment) => typeof segment !== "symbol")],
          code: issue.message
        })))
  ]
  if (!body || !targets.success) return { failure: invalid(c, issues) }
  if (audienceRequired && !input.audienceAll && targets.data.length === 0)
    return { failure: invalid(c, [{ path: ["targets"], code: validationMessageIds.audienceRequired }]) }
  const content: PostContent = {
    title: input.title,
    body,
    publisherGroupId: input.publisherGroupId,
    audienceAll: input.audienceAll,
    targets: targets.data
  }
  return { content }
}

/** Answers a write's failure with a stable code; null when it succeeded. */
function writeFailure(c: Context, result: PostWriteResult<object>) {
  if (result.status === "unauthorized") return c.json({ code: "FORBIDDEN" as const }, 403)
  if (result.status === "unavailable") return c.json({ code: "NOT_FOUND" as const }, 404)
  if (result.status === "conflict") return domainError(c, "post-changed")
  if (result.status === "failed") return c.json({ code: "INTERNAL" as const }, 500)
  return null
}

/** The News feed, Posts and their lifecycle, and unread state, mounted under `/api/v1`. */
export const postsRouter = createRouter()

postsRouter.openapi(routes.listNewsFeed, async (c) => {
  const { authorization, actor, dependencies } = await caller(c)
  const { cursor, limit, query } = c.req.valid("query")
  const after = cursor ? decodeNewsFeedCursor(cursor) : null
  if (cursor && !after) return invalid(c, [{ path: ["cursor"], code: "invalid_value" }])
  const [page, unread] = await Promise.all([
    listNewsFeed({ query: query || undefined, after, limit }, dependencies.database, dependencies.withAccess),
    listUnreadPostIds(dependencies.database, actor.userId)
  ])
  return c.json(
    {
      items: page.entries.map((entry) => ({ ...feedEntry(entry), unread: unread.has(entry.id) })),
      nextCursor: page.nextCursor,
      permissions: { create: authorization.can({ action: "post.create" }) }
    },
    200
  )
})

postsRouter.openapi(routes.listLatestPosts, async (c) => {
  const { dependencies } = await caller(c)
  const posts = await listLatestPosts(c.req.valid("query").limit, dependencies.database, dependencies.withAccess)
  return c.json({ items: posts.map(publishedFields) }, 200)
})

postsRouter.openapi(routes.listOwnDrafts, async (c) => {
  const { dependencies } = await caller(c)
  const drafts = await listOwnDrafts(dependencies.database, dependencies.withAccess)
  return c.json({ items: drafts.map((draft) => ({ ...draft, savedAt: iso(draft.savedAt) })) }, 200)
})

postsRouter.openapi(routes.getPostUnread, async (c) => {
  const { actor } = await caller(c)
  const [count, next] = await Promise.all([
    countUnreadPosts(c.var.database, actor.userId),
    nextUnreadPostChangeAt(c.var.database, actor.userId)
  ])
  return c.json({ count, nextChangeAt: next === null ? null : new Date(next).toISOString() }, 200)
})

postsRouter.openapi(routes.getPostComposeOptions, async (c) => {
  const { dependencies } = await caller(c)
  return c.json(await getPostComposeOptions(dependencies), 200)
})

postsRouter.openapi(routes.getPost, async (c) => {
  const { dependencies } = await caller(c)
  const post = await getPublishedPost(c.req.valid("param").postId, dependencies.database, dependencies.withAccess)
  if (!post) return c.json({ code: "NOT_FOUND" as const }, 404)
  return c.json(
    {
      ...feedEntry(post),
      permissions: {
        edit: post.permissions.update,
        publish: false,
        recall: post.permissions.unpublish,
        discard: false
      },
      revision: post.manageRevision
    },
    200
  )
})

postsRouter.openapi(routes.getEditablePost, async (c) => {
  const { dependencies } = await caller(c)
  const post = await getEditablePost(c.req.valid("param").postId, dependencies.database, dependencies.withAccess)
  if (!post) return c.json({ code: "NOT_FOUND" as const }, 404)
  const options = await getPostComposeOptions({
    ...dependencies,
    fixedPublisherId: post.identityFixed ? post.publisherGroupId : null
  })
  const { canRepublish, canDiscard, savedAt, ...rest } = post
  const published = post.state === "published"
  return c.json(
    {
      post: {
        ...rest,
        savedAt: iso(savedAt),
        permissions: {
          edit: true,
          publish: !published && (!post.recalled || canRepublish),
          // Whoever may change a published Post may also recall it.
          recall: published,
          discard: canDiscard
        }
      },
      options
    },
    200
  )
})

postsRouter.openapi(routes.createPost, async (c) => {
  const { dependencies } = await caller(c)
  const input = c.req.valid("json")
  const { content, failure } = readContent(c, input, input.publish)
  if (failure) return failure
  const result = await createPostCommand(content, input.publish, dependencies)
  if (result.status !== "success") return writeFailure(c, result) ?? c.json({ code: "INTERNAL" as const }, 500)
  c.var.scheduleDelivery()
  return c.json({ id: result.postId, revision: result.revision }, 201)
})

postsRouter.openapi(routes.saveDraft, async (c) => {
  const { dependencies } = await caller(c)
  const input = c.req.valid("json")
  const { content, failure } = readContent(c, input, input.publish)
  if (failure) return failure
  const result = await saveDraftCommand(
    c.req.valid("param").postId,
    content,
    input.publish,
    input.revision,
    dependencies
  )
  if (result.status !== "success") return writeFailure(c, result) ?? c.json({ code: "INTERNAL" as const }, 500)
  c.var.scheduleDelivery()
  return c.json({ id: result.postId, revision: result.revision }, 200)
})

postsRouter.openapi(routes.editPublishedPost, async (c) => {
  const { dependencies } = await caller(c)
  const input = c.req.valid("json")
  const { content, failure } = readContent(c, input, true)
  if (failure) return failure
  const result = await editPublishedPostCommand(c.req.valid("param").postId, content, input.revision, dependencies)
  if (result.status !== "success") return writeFailure(c, result) ?? c.json({ code: "INTERNAL" as const }, 500)
  c.var.scheduleDelivery()
  return c.json({ id: result.postId, revision: result.revision }, 200)
})

postsRouter.openapi(routes.unpublishPost, async (c) => {
  const { dependencies } = await caller(c)
  const result = await unpublishPostCommand(c.req.valid("param").postId, c.req.valid("json").revision, dependencies)
  if (result.status !== "success") return writeFailure(c, result) ?? c.json({ code: "INTERNAL" as const }, 500)
  c.var.scheduleDelivery()
  return c.json({ id: result.postId, revision: result.revision, unpublishedTo: result.unpublishedTo }, 200)
})

postsRouter.openapi(routes.discardDraft, async (c) => {
  const { dependencies } = await caller(c)
  const result = await discardDraftCommand(c.req.valid("param").postId, c.req.valid("json").revision, dependencies)
  if (result.status !== "success") return writeFailure(c, result) ?? c.json({ code: "INTERNAL" as const }, 500)
  return c.body(null, 204)
})

postsRouter.openapi(routes.markPostRead, async (c) => {
  const { actor } = await caller(c)
  const changed = await markPostRead(c.var.database, actor.userId, c.req.valid("param").postId)
  if (changed) c.var.scheduleDelivery()
  return c.json({ changed }, 200)
})
