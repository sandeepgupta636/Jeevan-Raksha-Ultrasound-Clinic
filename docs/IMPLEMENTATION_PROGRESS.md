# Implementation Progress

## Current phase: 7.4 — Step 4 Appointment Reports (complete; stop here)

### Phase 1 completed

- Inspected the project directory: it contained no application files, dependency manifests, or configuration.
- Read the complete supplied design reference at `C:\Users\Dell I7\Downloads\jeevan-raksha-website.html` (located in Downloads, outside the project directory).
- Recorded its identity, palette, typography, sections, responsiveness, booking UX, and static/client-side limitations in `PROJECT_SPEC.md`.
- Established the product invariants, proposed architecture, data model, risks, and phased implementation sequence.
- Created the initial permanent project documentation.

### Phase 2 completed

- Scaffolded Next.js 16.4.6 App Router with React 19.3.0, strict TypeScript, Tailwind CSS 4.3.3, ESLint, and npm lockfile.
- Initialized shadcn/ui with Radix components and added Button, Card, Badge, Input, and Textarea primitives.
- Added responsive public layout, bilingual clinic wordmark, anchor navigation, footer, and a homepage with verification placeholders only.
- Added the initial admin shell without a route; Phase 5 now uses it inside the server-protected admin layout. It contains no fake metrics.
- Added loading and error UI, `Asia/Kathmandu` formatting helpers, Zod environment validation, application metadata, `.env.example`, and lint/typecheck/build scripts.
- Added responsive teal/navy/amber design tokens, the reference typography direction, focus-visible styling, and reduced-motion behavior.
- No database models/migrations, authentication, appointment system, dashboard route, or unverified clinic content were added.

### Phase 3 completed

- Implemented public routes for Home (`/`), About, Doctor, Services, Contact, Appointment information, and Booking status.
- Added reusable page headings, verification-pending content, appointment callouts, responsive public navigation, and footer components.
- Centralized clinic profile fields and verification flags in `src/lib/config/clinic-content.ts`. Unverified doctor, clinic, service, and contact details are withheld; no unapproved photographs or fabricated claims are published.
- Added page-specific titles/descriptions and Open Graph metadata through `src/lib/config/seo.ts`. All public routes use `noindex, nofollow`; canonical URLs remain omitted until a verified production domain is configured. No clinic structured data was added.
- Appointment pages remain informational UI only: there are no available-slot claims, booking submissions, or success-shaped confirmations.
- Updated the project specification, decisions, and README for the approved Phase 3 behavior.

### Phase 4 implemented

- Added Prisma 7.10.1 PostgreSQL schema for `User`, `Patient`, `Service`, `Appointment`, `WorkingHours`, `BlockedPeriod`, singleton `ClinicSettings`, and `AuditLog`.
- Added an initial PostgreSQL migration with the appointment GiST exclusion constraint, exact interval/duration check, schedule/settings checks, and foreign keys.
- Configured Prisma 7 with `@prisma/adapter-pg`, PostgreSQL URL validation, a server-only reusable Prisma client with UTC database sessions, generation/migration/seed scripts, and Zod-validated typed repositories/settings inputs with bounded cursor pagination.
- Added development-only seed data: booking disabled, closed working hours, an inactive clearly labeled sample service, and a development-only duration value. No admin user, patient, production credentials, or real clinic data is seeded.
- Added validation tests and PostgreSQL integration tests for connection, patient creation, enum status, pending persistence, configured duration capture, overlaps, cancellation release, and concurrent inserts.
- No authentication, admin route, availability calculation, or public booking API was added; the existing public routes remain intact.

### Phase 5 completed — secure Doctor/Clinic Admin authentication

- Added Argon2id credential hashing/verification with the maintained `argon2` package. There is one admin login type, no patient/staff auth, no public registration, and no default password.
- Implemented high-entropy opaque session tokens with only SHA-256 hashes persisted. Sessions use HTTP-only, SameSite=Lax cookies, Secure in production, an 8-hour absolute expiry, server-side revocation, and revocation of all sessions after password changes.
- Added PostgreSQL-backed account/IP failed-login throttling using HMAC-derived identifiers: five failures per key in a 15-minute window trigger a 15-minute block. Advisory transaction locks serialize concurrent counter updates. Raw email/IP values are not stored in these records.
- Added login, logout, password-change flows, minimized authentication audit events, a protected admin layout, and an authenticated admin session API. The overview intentionally contains no fake metrics; appointment operations remain unimplemented.
- Added a one-time `npm run auth:setup-admin` CLI. It validates environment-supplied values, takes a PostgreSQL advisory lock, refuses to create a user if any user already exists, and never prints credentials.
- Added the auth persistence migration `20261127163000_admin_auth`. It was initially applied and verified on the disposable `jeevan_raksha_test` database, then applied to development after separate explicit approval. PostgreSQL 17.4 is in use.
- Added database-backed authentication tests, unauthenticated page/API guard tests, and auth-input validation tests. Test setup verifies `current_database()` before writes and cleans its fixture rows.

### Phase 6 implemented — availability and public booking

- Added the `nepali-date-converter` dependency behind `src/lib/calendar/bs-ad.ts`; it rejects invalid/unsupported dates and round-trips BS and AD date-only values. No hand-coded conversion table or BS database column was added.
- Added server-side service listing and availability APIs plus public appointment submission. Availability uses configured Kathmandu working hours, blocked periods, active appointment intervals, lead/horizon settings, and the configured duration; slots advance by that duration, as approved by the owner.
- Submission rechecks availability inside a database transaction, creates only `PENDING` appointments, and relies on the existing GiST exclusion constraint for concurrent overlaps. UUID idempotency keys make equivalent retries replay the original reference; conflicting reuse is rejected. Pending appointments do not expire and confirmation remains manual.
- Added public rate limits for service reads, availability queries, and submissions using separately namespaced HMAC identifiers in the existing `AdminLoginRateLimit` table. No client IP or booking details are stored in the rate-limit key.
- Replaced the informational booking placeholder with an accessible responsive form for service, patient name/phone/optional email, AD or BS date, server availability, time selection, review, and pending-reference success. The success view verifies a stored reference and exposes no patient contact details.
- Test coverage now includes calendar boundaries/known dates, nonstandard configured duration, Kathmandu instant conversion, blocked intervals, all seven statuses, pending persistence, idempotency, rate limiting, and simultaneous same-slot public submissions.
- No Prisma schema or migration changes were made. Integration tests verify the target is exactly `jeevan_raksha_test`; no Phase 6 test writes to the development database. The test suite cleans created service, patient, appointment, availability, and rate-limit fixtures.

### Validation

- `npx prisma validate` — passed.
- Prisma Client generation — passed with Prisma 7.10.1.
- Generated migration SQL comparison — passed; generated Prisma SQL matches the migration schema prefix, and all six custom integrity constraints are present.
- `npm run typecheck` — passed after the Phase 4.2 test and database-client changes.
- `npm run lint` — passed after the Phase 4.2 test and database-client changes.
- Phase 5 `npm run typecheck`, `npm run lint`, and `npm run build` — passed. The build contains `/admin`, `/admin/login`, `/admin/security`, and `/api/admin/session`; no booking routes were added.
- `npm run auth:setup-admin` with intentionally blank inputs — safely rejected the inputs before creating an account; no credentials were printed.
- At the original Phase 4 test run, `npm test` — 7 validation tests passed; 9 PostgreSQL integration tests were skipped because `TEST_DATABASE_URL` had not yet been configured.
- Phase 4.2 `npm test` — 23 passed (16 PostgreSQL integration and 7 validation), 0 failed, 0 skipped.
- `npm run build` — passed; all public routes remain statically generated.
- `npm audit` — passed with 0 vulnerabilities after updating Vitest and pinning the patched Prisma CLI transitive dependency.
- PostgreSQL 17.4 connectivity was verified for the separate local `jeevan_raksha` development and `jeevan_raksha_test` databases. The initial migration `20261127150000_initial_database` is applied and recorded on both; test-database migration status reports the schema is up to date. At Phase 4.2, all eight initial application tables, 14 ordinary indexes, both enums, and the GiST exclusion constraint were verified on the test database.
- Phase 5 migration `20261127163000_admin_auth` was applied to the local development database after explicit approval and to the disposable test database earlier. PostgreSQL verification found `AdminSession`, `AdminLoginRateLimit`, their expiry/attempt checks, the user foreign key, and the recorded applied migration.
- Integration coverage verifies all seven statuses, blocking/releasing status behavior, adjacent and overlapping intervals, database interval/duration checks, pending persistence, Kathmandu-midnight UTC storage/display, and concurrent independent connections. For overlapping concurrent inserts, exactly one committed and the other received PostgreSQL SQLSTATE `23P01`; a direct range query confirmed exactly one active overlapping row. Two concurrent non-overlapping inserts both committed.
- The Prisma PostgreSQL adapter had been interpreting timestamp parameters using the database's Kathmandu session timezone. Prisma client sessions now use UTC (`options: "-c timezone=UTC"`); integration checks validate the session timezone and the absolute UTC instant directly in PostgreSQL. Clinic display remains explicitly `Asia/Kathmandu`.
- Integration test setup verifies the current database is `jeevan_raksha_test` before any writes. After the latest test run, user, session, rate-limit, appointment, and patient row counts were all zero. Migration and integration commands did not target the development database.
- Phase 5 `npm test` — 34 passed (16 database integration, 6 auth integration, 2 authorization, and 10 validation), 0 failed, 0 skipped. The suite covered valid/invalid/unknown logins, concurrent failed-login throttling, session expiry/logout revocation, password changes, duplicate bootstrap prevention, anonymous dashboard redirect, and unauthenticated API denial.
- Earlier Phase 3 route checks confirmed noindex, canonical omission, and responsive overflow behavior; Phase 4 did not modify public UI.
- npm reports ESLint 9.39.5 as deprecated; it remains selected because the current Next.js ESLint plugin dependencies declare peer support through ESLint 9. Revisit when the Next.js lint ecosystem supports ESLint 10.

### Phase 6 validation

- `npm test` — 41 passed, 0 failed, 0 skipped across 5 test files. The PostgreSQL suite passed all 17 database integration tests against `jeevan_raksha_test`.
- `npm run typecheck` — passed.
- `npm run lint` — passed.
- `npm run build` — passed; public APIs are emitted as dynamic routes and static generation completed without database-backed API calls.
- Integration setup verifies `TEST_DATABASE_URL` targets `jeevan_raksha_test`, differs from `DATABASE_URL`, and `current_database()` is correct before test writes. No test or migration command modified the development database. Test fixtures were cleaned after the suite.
- Concurrency verification created exactly one overlapping public booking; the conflicting request received the safe slot-unavailable error. The database-level independent-connection tests also passed.

### Phase 7.1 completed — admin appointment management

- Added the admin-protected `/admin/appointments` page with bounded cursor pagination, server-side search, status/date filters, empty/error states, and a responsive appointment-card layout.
- Search and pagination filters use authenticated server actions, keeping patient search terms out of URLs. Date boundaries and displayed times use `Asia/Kathmandu`; appointment dates display in AD and BS without adding writable date columns.
- The list shows booking reference, patient name/phone, service, start/end time, and configured duration. It does not expose patient email, notes, or admin-only data beyond the protected page.
- Added authenticated server actions for confirm, reject, check in, complete, cancel, and no-show. Zod validation and server-side transition checks enforce the approved matrix; the submitted expected status is compared atomically to reject stale/concurrent actions.
- NO_SHOW is manual, restricted to CONFIRMED appointments at or after 15 minutes past the scheduled start instant, and cannot be triggered after check-in or automatically.
- Status updates and minimized `AuditLog` rows commit in one transaction. Terminal statuses cannot be reopened.
- No Prisma schema or migration changes were needed. Public booking, reservation rules, authentication architecture, and account data were not changed.

### Phase 7.1 validation

- `npm test` — 48 passed, 0 failed, 0 skipped. The database integration suite passed all 20 tests against `jeevan_raksha_test`; it verified listing filters/pagination, allowed/terminal transitions, the no-show threshold, audit records, and exactly one winner for concurrent stale admin actions.
- `npm run typecheck` — passed.
- `npm run lint` — passed.
- `npm run build` — passed; `/admin/appointments` is emitted as a protected dynamic/partial-prerendered route.
- Integration setup verified the database target before writes. Fixtures were cleaned; no development database or migration was modified.

### Phase 7.2 completed — clinic settings

- Added protected `/admin/settings` configuration for service creation/editing and activation/deactivation, per-service appointment duration, the fallback clinic duration, booking lead/horizon and calendar preference, booking enablement, weekly hours, and blocked periods.
- Existing services retain a nullable per-service duration and inherit the clinic default. Availability now returns slots using the selected service's effective duration, and new bookings snapshot that effective duration. Existing appointments are not rewritten.
- Weekly hours support one time range per weekday and closed days, matching the existing model. Schedule edits that would exclude future reserved appointments are rejected. Blocked periods use Kathmandu local date/time input and are rejected if they overlap an active reservation.
- Service/settings, weekly-hours, and blocked-period changes write minimized `AuditLog` rows in the same transaction. Settings writes and booking submissions share an advisory transaction lock to prevent submissions from validating against stale configuration.
- Public service/availability APIs read the persisted settings directly, so saved activation, duration, schedule, blocks, and booking toggle changes are reflected without stale application caching.
- Added migration `20261129105300_service_duration_minutes` for nullable positive `Service.durationMinutes`. It was applied to `jeevan_raksha_test` after explicit approval; it has not been applied to the development database.

### Phase 7.2 validation

- `npm test` — 55 passed, 0 failed, 0 skipped. The PostgreSQL integration suite passed all 24 tests on `jeevan_raksha_test`, including service duration snapshots, public availability duration, settings audit entries, blocked-period conflict handling, and schedule-change protection.
- `npm run typecheck` — passed.
- `npm run lint` — passed.
- `npm run build` — passed; `/admin/settings` is protected and both admin data pages defer database reads until request time.
- `npx prisma validate` — passed. `jeevan_raksha_test` migration status reports all three migrations applied and the schema up to date; no development DB migration or writes were performed.

### Phase 7.3 completed — dashboard overview and calendar

- Replaced the static admin overview with persisted appointment statistics and an upcoming appointments list. Today is counted in `Asia/Kathmandu`; status totals are all-time and clearly labeled. Upcoming entries are limited to the next eight future pending, confirmed, or checked-in appointments.
- Added protected `/admin/calendar` month, week, and day views, date navigation, and AD/BS date selection/display. Calendar queries use Kathmandu-local day boundaries and Sunday-first week ranges.
- Calendar-wide requests return only appointment dates and statuses; patient name, service, and reference are fetched only for the selected date. The selected-day detail includes appointment time, configured duration, and status.
- Added focused unit tests for calendar input validation, view ranges, and Kathmandu midnight-to-instant boundaries, plus a test-database integration test covering real dashboard aggregates and selected-date details.
- No schema changes or migrations were required. No development database reads/writes or administrator creation were performed.

### Phase 7.3 validation

- `npm test` — 60 passed, 0 failed, 0 skipped. The PostgreSQL integration suite passed all 25 tests against `jeevan_raksha_test`; it verified persisted dashboard counts, upcoming appointments, and selected-date calendar details.
- `npm run typecheck` — passed.
- `npm run lint` — passed.
- `npm run build` — passed; `/admin` and `/admin/calendar` are protected partial-prerendered routes whose database reads run at request time.
- `npx prisma validate` — passed. No schema changes or migration were needed.
- Integration setup verified the isolated test database before writes; fixtures were cleaned. No development database or admin account was modified or created.

### Phase 7.4 Step 2 completed

- Added a protected `/admin/patients` list with server-side name, phone, and email search, bounded bidirectional cursor pagination, creation date, and appointment count.
- Reused the existing patient schema, bounded pagination input, admin layout, and server-action authorization pattern. Duplicate phone numbers remain separate records.
- Selected only patient ID, name, phone, email, creation time, and appointment count. No schema or migration change was required.
- Focused validation and authorization tests passed; the isolated PostgreSQL integration suite passed against `jeevan_raksha_test`. Typecheck, lint, and production build passed.
- Patient details, appointment history, editing, deletion, and reports are not part of this step.

### Phase 7.4 Step 3 completed

- Added a protected patient detail route linked from the patient list. It displays the selected patient's name, phone, email, and creation date.
- Added newest-scheduled-first appointment history with bounded bidirectional pagination. All history queries and cursor checks are scoped to the patient ID; only service name, dates, duration, and status are selected.
- Appointment dates and times use `Asia/Kathmandu` and display AD plus BS through the existing converter, with an explicit unsupported-range fallback.
- Added focused authorization, validation, nonexistent-patient, cross-patient isolation, and pagination coverage. Focused tests passed (19); the isolated PostgreSQL integration suite passed against `jeevan_raksha_test` (28). Typecheck, lint, and production build passed.
- No schema or migration change was required. No development database or public booking/status workflow was modified.

### Phase 7.4 Step 4 completed

- Added protected `/admin/reports` with an inclusive date range bounded to 366 days. Filtering uses appointment start time and Kathmandu-local day boundaries.
- Added server-side database count/groupBy aggregation for total appointments, all appointment statuses, and services. Existing statuses/services and the no-service bucket display zero counts where applicable.
- Report responses contain aggregate counts only; no patient names, contact information, or appointment-level records are selected or returned.
- Added focused validation and authorization tests plus test-database integration coverage for Kathmandu date boundaries, status/service counts, and aggregate-only output. Focused tests passed (7); database integration tests passed (29); typecheck, lint, and production build passed.
- No schema or migration changes were required. Integration tests used only `jeevan_raksha_test`; the development database and appointment workflows were not modified.

### Phase 8.1 completed — documentation and migration readiness

- At that checkpoint, corrected project, setup, decision, and progress documentation to reflect Phases 1–7.3 complete and Phase 7.4 skipped; the Phase 7.4 Step 2 entry above supersedes that status.
- Migration `20261129105300_service_duration_minutes` is pending on development `jeevan_raksha`; all three migrations are applied to `jeevan_raksha_test`.
- No initial administrator account has been created.
- Documentation-only verification confirmed the migration names and consistency across the updated files. No application code, schema, or database was changed.

### Phases 8.2–8.5 completed

- Phase 8.2 hardened local-only initial-admin provisioning; focused tests, typecheck, and lint passed.
- Phase 8.3 added public request-body limits, trusted-proxy IP handling, and HTTP security headers; tests, typecheck, lint, and build passed.
- Phase 8.4 verified converter boundaries and added calendar/availability tests; tests, typecheck, lint, and build passed.
- Phase 8.5 completed as a read-only production readiness audit; no files or databases were modified.

### Approved booking patient-data expansion

- Public bookings now require exactly the patient fields full name, phone, and address, plus an appointment-level scan/reason. The existing shared phone validator is unchanged and does not impose a phone-prefix rule.
- New bookings no longer accept email; historical nullable patient email remains in the database. Address is stored as nullable `Patient.address` for compatibility with existing patient records; scan/reason uses the existing `Appointment.patientNote`.
- The patient detail page displays address and appointment history reason; the protected appointment list displays the appointment reason. The broader patient list and all public booking responses continue to exclude address/reason.
- Migration `20261129120000_patient_address` was created for review only. It has not been applied to the development or test database. Database integration tests requiring the new column must wait until the migration is separately approved and applied to `jeevan_raksha_test`.
- Focused booking/validation tests passed (23), as did TypeScript typecheck, lint, and production build. Database integration tests were intentionally not run because the test database does not have the new column migration.

### Next phase

The approved booking patient-data expansion is implemented; its migration still requires separate approval before application. The broader website redesign remains unstarted and requires its own approved implementation scope.

### Approved appointment booking workflow update

- Public booking is served by one shared modal in the public layout, opened from the header, footer, and appointment callouts. The three-step patient details, date/time, and review flow is retained.
- The booking date picker displays a Nepali BS month calendar; only tomorrow and the day after tomorrow are selectable. Both the client and server derive the date boundary from `Asia/Kathmandu`, and the availability/submission path rejects dates outside that range.
- Public booking and availability inputs no longer require a service. The clinic-wide configured appointment interval is used to generate slots and persist new appointment durations. Existing Service records, admin service management, and historical appointment relationships remain intact; service-specific duration metadata no longer affects public booking.
- Public forms require full name, phone, address, and visit reason. New requests remain `PENDING`; the review step says doctor approval is required. Existing server-side validation, rate limits, transactional availability recheck, idempotency, and database overlap constraint remain in place.
- Database schema and migration files were not changed and no database command was run. The patient-address migration remains unapplied.

## Phase tracking

| Phase | Scope | Status |
|---|---|---|
| 1. Analysis and foundation | Design/repository analysis, architecture, data model, risks, initial docs | Complete |
| 2. Scaffold and technical validation | App scaffold, design tokens, shared shells, environment/timezone utilities, quality baseline | Complete; checks passed |
| 3. Public design system and content | Responsive public pages, verification-gated content, and noindex SEO | Complete; clinic content still awaits verification |
| 4. Database architecture and Prisma | Models, migrations/constraints, client, repositories, development seed, tests | Complete; initial migration applied to development and test; Phase 4 suite passed |
| 5. Secure Doctor/Clinic Admin authentication | Argon2id login, opaque sessions, rate limits, bootstrap, password change, authorization | Complete; migration applied to development and test databases |
| 6. Availability and public booking | Maintained BS/AD converter, server slots, pending booking, public API | Complete; 41 tests passed; typecheck, lint, and build passed |
| 7.1 Admin appointment management | Protected listing, search/filter/pagination, audited status transitions, approved no-show policy | Complete; 48 tests passed; typecheck, lint, and build passed |
| 7.2 Clinic settings | Per-service durations, weekly schedule, blocked periods, booking toggle | Complete; test DB migration applied with approval; `npm test`, typecheck, lint, and build passed |
| 7.3 Dashboard overview and calendar | Persisted dashboard metrics, upcoming appointments, protected AD/BS calendar | Complete |
| 7.4 Patient management and reports | Steps 2–4: protected patient list, details/history, and aggregate reports | Complete |
| 8.1 Documentation and migration readiness | Correct phase/migration/account status documentation | Complete; documentation only |
| 8.2 Admin provisioning safety | Local database target checks and explicit confirmation | Complete |
| 8.3 Production security hardening | Body limits, proxy IP handling, security headers | Complete |
| 8.4 BS/AD calendar reliability review | Verify supported range and boundary behavior | Complete |
| 8.5 Production readiness audit | Read-only deployment/security/operations review | Complete; blockers documented |
