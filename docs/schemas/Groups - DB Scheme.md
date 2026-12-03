# Groups database schema

Groups have their own identities. Direct Membership records independent participation,
such as singer placement or a Helper's tenure. A Position appointment records one User's
tenure in one context Group. The fixed catalogue derives Memberships from that appointment,
so a handover changes one tenure even when it affects several rosters.

## Storage and dates

- [Organisation schema](../../apps/api/src/core/db/schema/org-structure.ts) for Groups, Choir and
  Section extensions, direct Memberships, and appointments. Groups, Memberships, and appointments
  use UUIDs, and User IDs use text. Choir and Section extensions reuse their Group's ID.
- [Voice schema](../../apps/api/src/core/db/schema/voice.ts) and
  [Voice feature guide](../../apps/api/src/features/voice/README.md) for the distinction between
  Section placement and a singer's additional Voice capabilities.
- [Fixed catalogue](../../packages/shared/src/core/org-structure/catalogue.ts) for Group names and
  lifecycle, and for each Position's context, prerequisites, and derived Memberships.
- [Organisation feature guide](../../apps/api/src/features/org-structure/README.md) for the
  public reads and commands, invariants, and locking rules.

A Group is CSK-wide or belongs directly to a Choir. Annual Groups have one concrete
identity per Organisational year, from 1 July through 30 June. Preparing a year creates its
Groups. Members and appointments get their own periods. Non-annual Groups may be archived
while preserving their dated participation.

Periods use Stockholm calendar dates with inclusive starts and exclusive ends. An open end
still requires the start date to have arrived. Use effective Membership reads for rosters and
audiences. They combine direct and derived Memberships, deduplicate Users, and retain the
appointments that supplied participation. The current catalogue also interprets historical
appointments, so a catalogue edit can affect historical reads.

Representation policies use the appointment's exact context Group. A derived Membership
in another Group can provide audience access without authority to represent it. Group Post
publishing and audience targeting ship under the [Post access rules](../../apps/api/src/core/authz/POLICIES.md).
See [authorization](../authorization.md) for other uses of appointment facts.

## Stored relationships

The diagram shows foreign keys. Effective Membership is a read of direct Memberships
and catalogue grants, so it has no table of its own.

```mermaid
erDiagram
    GROUP ||--o| CHOIR : extends
    GROUP ||--o| SECTION : extends
    CHOIR |o..o{ GROUP : scopes
    GROUP ||..o{ DIRECT_MEMBERSHIP : has
    USER ||..o{ DIRECT_MEMBERSHIP : participates
    GROUP ||..o{ POSITION_APPOINTMENT : gives_context
    USER ||..o{ POSITION_APPOINTMENT : holds
    DIRECT_MEMBERSHIP |o..o{ POSITION_APPOINTMENT : created_for
    USER ||--o{ VOICE_CAPABILITY : declares
```

| Table | What to look for |
| --- | --- |
| `group` | `type` chooses the catalogue rules. A null `choir_id` means CSK-wide. `organisation_year` identifies an annual Group. A null `name` lets the catalogue or Section label supply the name. |
| `choir`, `section` | Each uses `group_id` as its primary key and foreign key. A Section's `voice` can be a family such as B or a division such as B1. |
| `direct_membership` | A dated User–Group relationship. Sections and gig groups store a Voice division. Rekryteringskommittén stores a Voice family for its Helpers. |
| `position_appointment` | A dated User–Position relationship keyed to a concrete `context_group_id`. `position_code` comes from the catalogue. An annual appointment also stores its year. `created_membership_id` tracks the Choir Membership a Dirigent appointment creates when needed. |
| `voice_capability` | One row per User and Voice division they report being able to sing. It is independent of their placement in a Section or gig group. |

## Where rules are enforced

| Rule | Enforcement |
| --- | --- |
| One annual Group per type and year. Active explicit names are unique in their Choir or in CSK-wide scope. | PostgreSQL unique indexes. The name index treats null `choir_id` values as the same scope. |
| A User's direct Membership periods in a Group cannot overlap. A Position in one context has at most one holder on a date. A User cannot hold two elected Positions on the same Board at once. | PostgreSQL range exclusions. Adjacent periods can meet at their shared boundary. |
| Group shape, appointment context type, annual periods, and the Voice fields allowed on a direct Membership follow the catalogue. | Schema checks and policy triggers. |
| Independent Membership covers each prerequisite appointment throughout its tenure. Section placement requires covering Choir Membership and at most one overlapping Section per Choir. | Organisation commands coordinate the affected records in a transaction. |

## Worked examples

**One Board appointment, two Memberships.** Anna holds Första konsertmästare in Board
26/27 from 1 July 2026 to 1 July 2027. Her one appointment gives her effective Membership
in that Board and its year's Konsertmästeri for the same dates. Ending her appointment
ends both contributions.

**Three Choir appointments, one committee roster.** Sara, Nils, and Eva hold Konsertmästare
in KK, MK, and DK respectively. Their independent Choir Memberships cover their tenures.
Each appointment grants Membership in the same year's Konsertmästeri. The roster includes
all three alongside Anna because each appointment occupies a different context. Ending
Sara's appointment preserves her direct KK and Section Memberships.

**Different tenures in a continuing Group.** Olof is Stämförälder in KKB and Erik is
Sekreterare on the Board. Both appointments grant Membership in Föräldramötet. Olof's
appointment can continue across July, while Erik's Board appointment ends with its year.
If one User holds both responsibilities, the effective roster shows one User with both
appointments.

**Helper, handover, and renewal.** Cecilia starts as a Helper in Sexmästeriet. When she takes
the Board's Sexmästare Position, her Helper period ends at the new tenure's start and the
appointment supplies her Membership. A January handover to David preserves Cecilia's
earlier tenure for historical reads. David continuing into the following year requires a
new appointment in that year's Board.

## Migrations

The [organisation redesign migration](../../apps/api/drizzle/20261116194645_redesign-organisation-appointments/migration.sql)
requires an empty Group table and recreates the participation model without converting old
Group identities. Use the [operations cutover guide](../../apps/api/src/cli/README.md#organisation-model-cutover)
for resetting disposable data or planning a cutover with retained references.

Drizzle snapshots omit hand-written rules including Voice domains, range exclusions, and
policy triggers. Keep the TypeScript catalogue and the SQL rules aligned when changing
them, and verify migrations and constraints against a disposable PostgreSQL database.
