# Messaging

Messaging is a feature module for private Conversations and Messages. Domain terminology and
product rules live in [`GLOSSARY.md`](../../../../../GLOSSARY.md#messaging); this document explains where
the implementation lives and how its parts depend on one another.

## Structure

```text
apps/api/src/features/messaging/
  http/          routes under /api/v1/conversations, and the failure kinds' HTTP statuses
  model/         Direct Conversation rules and the context every operation receives
  group-conversations/  creation, additions, renaming, departure, and group write authorization
  sending/       owns all Message-send behavior
  read-models/   screen-shaped reads: the inbox, member search, a Conversation page, read marking
  reading/       shared read-only Direct Conversation lookup
  unread/        the count of Conversations with unread Messages, shown on the navigation
  activity/      real-time recipients, access checks and notification content
apps/web/src/features/messaging/
  queries.ts     the inbox, Conversation page and unread count queries
  ui/            screens, commands through the generated client, and client interaction
packages/shared/src/features/messaging/model/
                 Message body and Group rules and the failure kinds, which both apps use
```

Dependencies point from `http` into the other API folders. `sending` may use `model` and core
infrastructure. Operations take a `MessagingContext` (the database, and an `authorize` that
resolves the acting User) instead of reading ambient request state.

Code outside `sending` must not call `append-message.ts` or `direct-recipient.ts` directly.

## Where changes belong

- Change sender authentication, Conversation authorization, idempotency, transaction ordering, or
  Message persistence in `sending/`. Protected reads and commands call the context's
  `authorize({ action: "app.access" }, tx?)`. The routes resolve the request's session once, and a
  transaction rechecks the User's status inside it. Read
  [`sending/README.md`](sending/README.md) before changing that module.
- Change shared Message body rules in `packages/shared`, and pure Direct Conversation rules in
  `model/`.
- Change rendering, form behavior, navigation, or cache invalidation in the web app's `ui/`. After a
  write it invalidates `conversationsQueryKey`; real-time changes do the same through
  `affectedReads`.
- Keep reads shaped for a screen in `read-models/`. For example, the inbox query returns the inbox
  view model; it is not part of the sending interface.
- `reading/` provides the active-pair lookup used when opening messaging from a profile.
  An existing Direct Conversation opens directly; otherwise the shared conversation dialog opens
  with that member selected. Looking up a destination creates neither a Conversation nor a Message.

The `conversation/` folder names follow the domain language. “Thread” and “chat” are intentionally not
used as synonyms for Conversation.


## Group Conversations

Active members can add or re-add Users and rename the Conversation. The creator's identity is
attribution, not an ownership role. Membership changes and sends serialize on the Conversation row;
departure stores the last visible Message sequence. Group timeline reads and read-marker updates
hold a shared lock on the viewer's membership row to keep the departure cutoff stable without
contending with sends on the Conversation row. Direct reads do not lock the Conversation row.
Inbox queries apply the departure cutoff to both previews and unread counts. Former members
receive the current name and their retained Messages, but no current member list.

Creation needs no Message. Joining or rejoining initializes the read cursor through existing
history; adding an already active member preserves their cursor. Empty groups remain retained,
with no former member able to reactivate them. The UI uses the same update behavior as Direct
Conversations. Live updates and Message notification delivery use the shared
[SSE/Redis infrastructure](../../core/realtime/README.md). `activity/` owns current
Conversation recipients, live access checks, and signed-history notification acknowledgement.
Only newly persisted Messages enqueue activity; an exact retry never queues another intent.
The navigation’s Messages badge counts Conversations with unread Messages and refreshes as activity arrives.

Creation and addition requests accept at most 100 submitted member IDs, including duplicates
and blanks, before normalization or opening a transaction. The creator is included automatically
on creation. This bounds each membership operation, rather than the total size of a Conversation.
User validation locks a batch in ID order; membership and read-cursor writes use bulk inserts,
with read cursors initialized only for new or rejoined members.

Group creation requires an idempotency key scoped to the authenticated creator. Both creation
forms retain their key across retries and generate a new key when the name or selected members
change. A creator/key advisory lock serializes simultaneous submissions, and a database unique
index prevents duplicate persisted intents. The original normalized name and sorted, deduplicated
member IDs are hashed when the group is created. An exact retry returns the original Conversation;
reusing the key with different details raises `idempotency-key-reused`. Renaming, membership changes
and departure do not change that original fingerprint or cause a retry to reset group state.
Groups created before this contract have no creation key or fingerprint.
