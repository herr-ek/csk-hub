# Events database schema

The Hub supports Event management, the member calendar, Responses and Registrations. The
schema also supports Attendance for future workflows. See the [Events feature guide](../../apps/api/src/features/events/README.md)
for commands and application invariants, and the [glossary](../../GLOSSARY.md#events) for terminology.

## Storage

The [Drizzle schema](../../apps/api/src/core/db/schema/events.ts) defines the tables, keys,
and relations. The [Events migration](../../apps/api/drizzle/20261008134757_events/migration.sql)
contains the hand-written checks and erasure triggers.
Their migration to application code is tracked in [issue #171](https://github.com/herr-ek/csk-hub/issues/171).

- Each Event is a flat calendar occurrence with its own lifecycle, Targets, and participation
  records. A Series groups occurrences and holds no template. Rehearsal, Gig, and Social have
  separate extension rows for their type-specific fields.
- Events, Locations, Series, and Groups use UUIDs. User references use text IDs. Event times
  are stored as `timestamptz`. All-day Events use Stockholm midnight boundaries, with an
  exclusive end at the start of the day after the last day.
- Targets select the Audience. The Organiser group identifies who may manage the Event.
  For example, Gigmästeri can organise a Gig whose Target is the gig group. For current
  management grants and the Board's rehearsal exception, see [Event authorization](../authorization.md#events).
- Event deletion cascades to its participation records. User Erasure preserves participation
  rows with a null User ID. The migration clears free-text Response comments and reasons,
  Registration comments, and text answers when the User is erased.

## Stored relationships

```mermaid
erDiagram
    EVENT_SERIES |o..o{ EVENT : groups
    LOCATION |o..o{ EVENT : hosts
    GROUP |o..o{ EVENT : organises
    EVENT ||..o{ EVENT_TARGET : selects_audience
    GROUP |o..o{ EVENT_TARGET : matches
    EVENT ||..o{ EVENT_DETAIL : displays
    EVENT ||--o| REHEARSAL : extends
    EVENT ||--o| GIG : extends
    EVENT ||--o| SOCIAL_EVENT : extends
    EVENT ||..o{ EVENT_RESPONSE : collects
    USER |o..o{ EVENT_RESPONSE : submits
    ABSENCE_REASON |o..o{ EVENT_RESPONSE : explains
```

- **Event and extension rows.** `event` holds the time range, lifecycle, participation
  mode, and optional deadline. Rehearsal holds an optional leader, Gig holds an optional
  responsible User and external contact details, and Social holds free-text cost information.
  Each extension uses the Event ID as its primary key and references `(id, type)`.
- **Target and detail rows.** `event_target` stores a Group, Voice family, or both.
  The Audience is computed from those rows. `event_detail` stores an ordered label and
  value for display, such as dress code.
- **Response rows.** `event_response` stores one answer per Event and User. A No can
  carry a preset `absence_reason` or free-text reason. A comment is a separate field.
  An archived preset remains linked from existing Responses.

## Where rules are enforced

| Rule | Enforcement |
| --- | --- |
| End follows start. Call time and response deadline cannot follow the start. A deadline requires a participation mode that collects something. | PostgreSQL checks on `event`. |
| An extension matches the Event type. Every Event of an extensible type gets its row. | The composite foreign key enforces the match. The Events write path creates or replaces the extension. |
| A Target specifies at least one criterion. Duplicate Group and Voice combinations are rejected, including pairs with a null criterion. | PostgreSQL check and `NULLS NOT DISTINCT` uniqueness. |
| An Event cannot change to a mode that would strand its Responses, Registrations, or questions. | `event_participation_mode_change_check` trigger. |
| A Response write requires a Published Event in a response mode. Strict mode permits Yes or No, with a reason required for No. | `event_response_check` trigger, plus checks limiting a Response to one reason and reasons to No. |
| The responder belongs to the Audience and the Event has yet to start. | The Events Response command. |
| A Registration belongs to an Event in Registration mode. An active one (Registered or Waitlisted) requires a Published Event. | `event_registration_check` trigger, replaced in the [capacity migration](../../apps/api/drizzle/20261211114020_event-registration-capacity/migration.sql). |
| A capacity is positive and only set in Registration mode. | `event_registration_capacity_check`. |
| Confirmed Registrations never exceed the capacity, and places go to the Waitlist in sign-up order. | The Events Registration commands, which lock the Event row. |

## Audience and Responses

With no Targets, an Event is for every active User, including Users without a Choir
Membership. Match any Target, and require both criteria when a Target includes a Group
and a Voice family. The Audience uses effective Membership, including appointment grants,
on the Stockholm date of the Event start. Before the start, a Membership that has already
ended stops granting access. From the start onward, the historical Membership preserves
viewing after departure, including for multi-day Events.

Published and Cancelled Events appear on the calendar. Drafts are accessed through
management. Audience members can respond to a Published Event in a Response mode until
it starts. An answer after the response deadline counts and is marked late. See the
[Events feature guide](../../apps/api/src/features/events/README.md#calendar) for which
Response summaries the calendar exposes, and [participation access](../authorization.md#event-participation-access)
for private fields.

## Registrations and Attendance

Registrations, their questions and answers, and Attendance have storage and database tests;
Attendance has no workflow yet.

```mermaid
erDiagram
    EVENT ||..o{ EVENT_REGISTRATION : accepts
    USER |o..o{ EVENT_REGISTRATION : submits
    EVENT ||..o{ EVENT_REGISTRATION_QUESTION : asks
    EVENT_REGISTRATION_QUESTION ||..o{ EVENT_REGISTRATION_QUESTION_OPTION : offers
    EVENT_REGISTRATION ||--o{ EVENT_REGISTRATION_ANSWER : contains
    EVENT_REGISTRATION_QUESTION ||--o{ EVENT_REGISTRATION_ANSWER : receives
    EVENT_REGISTRATION_ANSWER ||--o{ EVENT_REGISTRATION_ANSWER_CHOICE : selects
    EVENT_REGISTRATION_QUESTION_OPTION ||--o{ EVENT_REGISTRATION_ANSWER_CHOICE : selected_as
    EVENT ||..o{ EVENT_ATTENDANCE : records
    USER |o..o{ EVENT_ATTENDANCE : attends
```

Registrations are distinct from Responses. `Registered` holds a confirmed place and
`Waitlisted` waits for one; `registered_at` is the place in the queue, set when the User signs
up or rejoins and kept through answer edits and promotions. An optional
`event.registration_capacity` limits the confirmed places. Withdrawal keeps the Registration row
and its answers. Answers to every required question are needed at sign-up, even to wait. The
Event's `respond_by` closes sign-ups and answer edits, so there are no late Registrations.
Attendance records what happened independently of either form of advance participation.

An answer is keyed by Registration and question. Text and Checkbox answers use fields
on that row. Single- and multiple-choice answers use a row per selected option, with a
composite foreign key that keeps the option within the answered question. The answer
and choice foreign keys prevent deleting a question with answers or an option already
chosen while allowing deletion of the whole Event.

The Registration answer trigger checks that an answer's Registration and question belong
to the same Event. That check runs when the answer is written. A future workflow that moves
a Registration or question between Events would need to preserve that invariant on those
writes too. See the [deferred participation rules](../authorization.md#deferred-participation-workflows)
before adding an Attendance workflow.
