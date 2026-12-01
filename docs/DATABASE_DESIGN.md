# Database Design

## Status

The persistence foundation, Phase 6 public booking engine, Phases 7.1–7.3 admin modules, and Phase 7.4 Steps 2–4 patient/report features are implemented with Prisma 7.10.1 and PostgreSQL. Migration `20261129105300_service_duration_minutes` was applied to the disposable `jeevan_raksha_test` database after explicit approval and verified there. It has not been applied to the development database; no development database was used for Phase 7.2 or Phase 7.4 integration tests.

The initial migration `20261127150000_initial_database` and authentication migration `20261127163000_admin_auth` are applied on the local `jeevan_raksha` development and `jeevan_raksha_test` disposable databases. PostgreSQL 17.4 is in use. Phase 6 integration tests verify `current_database()` is `jeevan_raksha_test` before test writes; no Phase 6 test writes to development.

Migration `20261129120000_patient_address` adds nullable `Patient.address` and has been created for review only. It has not been applied to either database. Public booking now requires full name, phone, address, and scan/reason; existing patient email data remains in the schema but is not accepted by new public bookings.

## Design principles

- PostgreSQL enforces appointment interval integrity, including concurrent writes.
- Appointment starts/ends are canonical Gregorian instants in `timestamptz(3)`. Clinic-local Gregorian date and wall time are derived using `Asia/Kathmandu`; BS/AD conversion is not duplicated into persistence.
- New appointment duration comes from the singleton clinic setting and is copied onto the appointment. Existing interval/duration values are not rewritten when settings change.
- `PENDING`, `CONFIRMED`, and `CHECKED_IN` reserve time indefinitely. `REJECTED`, `CANCELLED`, `COMPLETED`, and `NO_SHOW` do not.
- Patient records are operational data only; no patient or staff login models exist. Phone is indexed but not unique.
- Patient contact and note data must be minimized and excluded from logs.

## Implemented entities

The canonical schema is [prisma/schema.prisma](../prisma/schema.prisma). The generated migration is [migration.sql](../prisma/migrations/20261127150000_initial_database/migration.sql).

| Model | Storage and relationships |
|---|---|
| `User` | Sole doctor/admin identity: id, name, unique email, Argon2id password hash, active flag, timestamps. No role, patient accounts, or staff accounts. |
| `Patient` | Full name, searchable non-unique phone, optional historical email, nullable address, timestamps. Appointment deletion is restricted while this record is referenced. |
| `Service` | Name, description, nullable duration override, active flag (defaults false), display order, timestamps. A null duration inherits the clinic default for existing/unconfigured services. |
| `Appointment` | Unique opaque reference, patient FK, optional service FK, `startAt`, `endAt`, persisted `durationMinutes`, status, optional patient/admin notes, timestamps. |
| `WorkingHours` | One row per weekday (0 Sunday–6 Saturday), open flag, optional local opening/closing times. Database checks require valid times on open days and null times on closed days. |
| `BlockedPeriod` | Absolute start/end instants and optional internal reason. Full-day blocks are the interval between consecutive Kathmandu midnights; partial-day blocks are arbitrary bounded intervals. |
| `ClinicSettings` | Enforced singleton `id = 'clinic'`; fixed timezone; required configurable duration; optional minimum lead minutes and maximum horizon days; AD/BS display preference; booking disabled by default; optional updater. |
| `AuditLog` | Nullable user FK, action, entity type/id, optional JSONB details, timestamp. Admin appointment status changes record only the old/new status and actor; authentication events omit passwords, session tokens, raw email/IP, and credentials. |
| `AdminSession` | Admin FK, unique SHA-256 hash of a random opaque session token, creation/absolute expiry timestamps, and nullable revocation timestamp. User deletion cascades to sessions. |
| `AdminLoginRateLimit` | HMAC-SHA-256 account/IP key hash, failed-attempt count, window start, block expiry, and update timestamp. Raw email and IP are not persisted. |

Public booking rate limits reuse `AdminLoginRateLimit` without a schema migration. Their HMAC keys use a distinct `public-booking` namespace and separate `services`, `availability`, and `submission` scopes; no raw client IP is persisted. Deployment must overwrite client-IP headers at a trusted proxy.

`AppointmentStatus` contains `PENDING`, `CONFIRMED`, `CHECKED_IN`, `COMPLETED`, `CANCELLED`, `NO_SHOW`, and `REJECTED`. `REJECTED` is included to preserve the established business rule even though it was omitted from the requested list. Only pending, confirmed, and checked-in statuses reserve time.

`Service.durationMinutes` is an optional service-specific override. A null value falls back to `ClinicSettings.defaultAppointmentDurationMinutes`, preserving existing records and settings; new appointments snapshot their actual duration. Clinic settings and recurring hours have no assumed business defaults in the schema. The existing weekly-hours model supports one open/close range per weekday, not multiple ranges. The development seed uses closed hours and a clearly marked example duration.

### Relationship diagram

```mermaid
erDiagram
  User ||--o{ AuditLog : records
  User ||--o{ AdminSession : owns
  User o|--o| ClinicSettings : updates
  Patient ||--o{ Appointment : has
  Service o|--o{ Appointment : classifies
  User {
    string id PK
    string name
    string email UK
    string passwordHash
    boolean isActive
  }
  Patient {
    string id PK
    string fullName
    string phone IDX
    string email
  }
  Service {
    string id PK
    string name
    string description
    boolean isActive
    int displayOrder
  }
  Appointment {
    string id PK
    string referenceNumber UK
    string patientId FK
    string serviceId FK
    datetime startAt
    datetime endAt
    int durationMinutes
    AppointmentStatus status
  }
  WorkingHours {
    string id PK
    int dayOfWeek UK
    boolean isOpen
    time openingTime
    time closingTime
  }
  BlockedPeriod {
    string id PK
    datetime startDateTime
    datetime endDateTime
    string reason
  }
  ClinicSettings {
    string id PK
    string timezone
    int defaultAppointmentDurationMinutes
    int minimumAdvanceMinutes
    int maximumAdvanceDays
    CalendarDisplayPreference calendarDisplayPreference
    boolean bookingEnabled
  }
  AuditLog {
    string id PK
    string userId FK
    string action
    string entityType
    string entityId
    json details
    datetime createdAt
  }
  AdminSession {
    string id PK
    string tokenHash UK
    string userId FK
    datetime createdAt
    datetime expiresAt
    datetime revokedAt
  }
  AdminLoginRateLimit {
    string keyHash PK
    int failedAttempts
    datetime windowStartedAt
    datetime blockedUntil
    datetime updatedAt
  }
```

Patient deletion is restricted while appointments refer to the record. Deleting a service or user preserves history by setting the optional reference to null. Retention and anonymization are still owner decisions.

### Admin authentication persistence

- Session cookies contain a cryptographically random opaque token; only its SHA-256 hash is stored in `AdminSession`. Sessions expire absolutely after 8 hours, are revocable individually, and are also revoked after a password change. The cookie is HTTP-only, SameSite=Lax, scoped to `/`, and Secure in production.
- Login failures are counted independently by HMAC-hashed account and IP keys. Five failed attempts in a 15-minute window block the exhausted key for 15 minutes. Successful authentication clears the current account/IP counters. No raw email or IP is stored in the rate-limit table.
- The login action reads `x-real-ip`, falling back to the first `x-forwarded-for` value. Production hosting must overwrite/sanitize these headers at a trusted proxy; the account-key limiter remains independent.
- The database uses advisory transaction locks to serialize counter changes for each key. This prevents concurrent failed requests from bypassing the threshold; the disposable-database integration test exercises concurrent counter updates.
- Expired/revoked session rows older than 24 hours and stale rate-limit rows are opportunistically pruned. No background expiration job exists.
- `AUTH_SECRET` is required at runtime for keyed rate-limit hashes and must be generated locally from a cryptographically secure random source. It is not stored in the client bundle.

## Appointment integrity and concurrency

The migration adds a PostgreSQL GiST exclusion constraint over half-open timestamp ranges:

```sql
ALTER TABLE "Appointment"
ADD CONSTRAINT "Appointment_no_blocking_overlap"
EXCLUDE USING gist (
  tstzrange("startAt", "endAt", '[)') WITH &&
)
WHERE ("status" IN ('PENDING', 'CONFIRMED', 'CHECKED_IN'));
```

PostgreSQL serializes conflicting exclusion checks, so simultaneous inserts cannot both reserve overlapping intervals. `[startAt, endAt)` permits back-to-back appointments while rejecting all positive overlap. Cancellation, rejection, completion, and no-show remove rows from the partial constraint index and release their intervals. No expiry job, automatic transition, or auto-confirmation is present.

The same migration checks `startAt < endAt`, positive duration, and `endAt = startAt + durationMinutes`. Other checks enforce valid working-hour intervals, positive booking duration, the single clinic settings row, and `Asia/Kathmandu`. The exclusion constraint is raw SQL because Prisma schema syntax does not model it.

Application persistence validates availability, working hours, blocked periods, and booking policy on the server. The database constraint is the final integrity guard, not a substitute for those checks. The public booking transaction recalculates availability immediately before creating a `PENDING` appointment, and translates only the named exclusion conflict into a safe slot-conflict result. No pending expiration or automatic confirmation exists.

### Admin status transitions

The approved transitions are `PENDING` → `CONFIRMED`/`REJECTED`/`CANCELLED`, `CONFIRMED` → `CHECKED_IN`/`CANCELLED`/`NO_SHOW`, and `CHECKED_IN` → `COMPLETED`. `REJECTED`, `CANCELLED`, `COMPLETED`, and `NO_SHOW` are terminal. No-show is a manual action restricted to a confirmed appointment at or after 15 minutes past its canonical start instant; checked-in appointments cannot become no-show. No automatic no-show or pending expiry runs.

The admin status service requires the submitted expected status to match the current database value, then performs a conditional update and inserts the minimized `AuditLog` record in the same transaction. Stale or concurrent actions are rejected; an audit failure rolls back the status change. The schema and migration history were not changed for Phase 7.1.

## Admin clinic settings

- Services can be created, edited, activated, and deactivated. `Service.durationMinutes` overrides the clinic fallback when set; the effective duration is recalculated by the public availability engine and copied into new appointments. Existing appointment intervals/durations are never rewritten.
- Weekly hours use the existing single `WorkingHours` row per weekday and support one open/close range or a closed day. Multiple ranges/split shifts are not represented by the schema and were not added.
- Blocked periods use clinic-local dates and times converted into canonical `timestamptz` instants. A new block overlapping any PENDING, CONFIRMED, or CHECKED_IN appointment is rejected. Schedule changes that would leave an existing future reservation outside the new hours are rejected.
- Clinic booking enablement and lead/horizon settings are persisted in the singleton `ClinicSettings`. Enabling booking requires at least one active service and one open weekday.
- Settings updates and minimized audit records commit transactionally. A shared PostgreSQL advisory transaction lock serializes booking submissions with settings updates, so submissions revalidate using the latest service, hours, blocks, and clinic booking configuration.
- Admin settings reads/actions require the existing admin session. Public service and availability APIs read the persisted settings directly and do not cache stale results.

## Date, time, and calendar representation

- `Appointment.startAt` and `Appointment.endAt` are PostgreSQL `timestamptz(3)` values represented as JavaScript `Date` instances (absolute instants). The Prisma PostgreSQL adapter session is explicitly set to UTC because its timestamp serialization and result normalization assume UTC; clinic display remains explicitly formatted in `Asia/Kathmandu`.
- Do not add a separately writable `appointmentDate` or wall-clock time column: derive clinic-local Gregorian date/time from the instants with `Asia/Kathmandu`, preventing redundant values from disagreeing.
- Recurring `WorkingHours` use PostgreSQL `time(0)` local wall-clock values interpreted only in the clinic timezone. Blocked periods use absolute instants; full-day intervals are constructed from local midnight boundaries in the clinic timezone.
- BS dates are a selection/display representation only. No BS date is persisted and no finite hand-coded conversion range is used. `nepali-date-converter` is isolated behind `src/lib/calendar/bs-ad.ts`; its supported BS data range (2000–2090) and known-date conversions are tested, and unsupported dates are rejected.
- `ClinicSettings.timezone` is constrained to `Asia/Kathmandu`.

Migration `20261129105300_service_duration_minutes` adds a nullable positive-integer `Service.durationMinutes` column. Existing service data is preserved unchanged; null means use the clinic default. The migration is applied only to the disposable test database; applying it to development still requires explicit approval. Migration `20261129120000_patient_address` adds the nullable patient address column and remains unapplied pending explicit approval.

## Data access and pagination

`src/server/db/client.ts` is marked `server-only` and reuses the Prisma client during development reloads. Prisma 7 uses the PostgreSQL driver adapter with `options: "-c timezone=UTC"`; connection strings are validated as PostgreSQL URLs and remain server-side.

Zod input schemas and server-only repositories live in `src/server/`. Patient, appointment, clinic settings, services, weekly working hours, blocked periods, booking, report, and pagination inputs are validated. The admin appointment list supports bounded 20-record cursor pages, server-side search, status/date filters, and selects only fields needed by the authorized admin view. The patient detail history is bounded and cursor-paginated by `patientId`, ordered by appointment start time newest first, and selects only appointment date/time, duration, status, scan/reason note, and service name; cursors are checked against the same patient. Appointment reports use database `count`/`groupBy` aggregates over a maximum 366-day inclusive range of appointment start times bounded at Kathmandu-local midnights. They return only totals, status counts, and service counts, with zero-count statuses/services represented; no patient or appointment records are loaded for reporting. Patient search, history paging, and report filtering use authenticated server actions rather than query strings. Booking availability uses configured working hours, blocked periods, active appointments, clinic-local time, lead/horizon settings, and the effective service duration (service override or clinic fallback). Slot steps equal the selected service's effective duration. Public booking accepts full name, phone, address, and scan/reason, stores address on `Patient` and the reason in the existing `Appointment.patientNote`, and remains idempotent and `PENDING` only; no patient login or account is created.

## Migration, generation, and seed

```powershell
npm run db:generate
npm run db:migrate:dev
npm run db:migrate:deploy
npm run db:migrate:status
npm run db:studio
```

Prisma configuration is in `prisma.config.ts`. Set `DATABASE_URL` to a development PostgreSQL database before running Prisma commands that need it. Keep credentials in an ignored `.env`; do not commit real credentials.

The development-only seed is run with:

```powershell
$env:NODE_ENV = "development"
npm run db:seed
```

It refuses to run outside `NODE_ENV=development`, requires a local database host, and rejects production-named databases. It creates a singleton setting with booking disabled and a 30-minute development-only value, closed weekly hours, and an inactive service labeled as development sample data. It creates no admin, patient, or real clinic records; no production credential is hardcoded.

The one-time admin CLI is `npm run auth:setup-admin`. It requires `ADMIN_SETUP_NAME`, `ADMIN_SETUP_EMAIL`, and `ADMIN_SETUP_PASSWORD` in the process environment, validates a minimum 12-character password, serializes provisioning with a PostgreSQL advisory lock, and refuses to create an account when any `User` already exists. It never logs credentials. Apply the approved migration to the intended database before running it; do not use the setup command against a database containing an existing user.

## Indexes and test coverage

Appointments are indexed by start, status/start, patient/creation, and service/start. The partial GiST index supports overlap integrity. Patient phone is indexed but non-unique. Audit rows are indexed by entity and user timelines.

`tests/database.integration.test.ts` verifies the dedicated `jeevan_raksha_test` target is separate from `DATABASE_URL` and checks `current_database()` before making changes. Its coverage exercises public booking, per-service duration snapshots, settings audit entries, blocked-period and schedule conflict protection, database interval integrity, all seven statuses, admin transition rules, no-show boundary handling, and concurrent admin status actions. Other suites verify authentication and authorization. All database integration suites require the separate, migrated, disposable `TEST_DATABASE_URL` and print an explicit skip reason if it is absent.

## Deferred decisions

- Privacy notice/consent, retention, deletion/anonymization, backups, and hosting/data-residency requirements.
- Patient deduplication and merge behavior.
- Operational lead-time/horizon values and same-day cutoff; slot alignment follows the owner-approved configured-duration step.
- How schedule/settings changes interact with existing reservations.
- Privacy notice/consent, contact/retention policy, backups, and hosting/data-residency requirements.
- Password recovery, MFA, secret rotation, audit-log retention, and production bootstrap operations remain owner/deployment decisions.
