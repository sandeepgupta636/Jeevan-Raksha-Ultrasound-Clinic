# Decisions and Approval Questions

## Confirmed requirements

These are fixed and must not be changed without explicit owner direction:

- One Doctor/Clinic Admin login type only; no staff accounts or permissions and no patient accounts.
- Public booking requests start `PENDING`; an admin manually confirms or rejects.
- Pending appointments never expire automatically and reserve their interval indefinitely.
- Rejected/cancelled appointments release intervals when appropriate.
- Admin-configurable appointment duration; never hardcode a fixed duration.
- Canonical Gregorian appointment storage, BS and AD display/selection using a reliable conversion solution, and `Asia/Kathmandu`.
- Server-side availability validation and protection against simultaneous duplicate/overlapping bookings.
- Technology direction: Next.js App Router, React, strict TypeScript, Tailwind, shadcn/ui, Lucide, PostgreSQL, Prisma, Argon2id, Zod, React Hook Form, Recharts, and date-fns. Admin sessions are opaque, server-managed database records rather than Auth.js JWT sessions.
- No fabricated clinic facts or fake dashboard metrics.

## Current implementation and migration status

- Phases 1–7.3 are complete. Phase 7.4 Steps 2–4 implement the protected patient list, detail/history page, and aggregate-only appointment reports.
- Development database `jeevan_raksha` has the initial and admin-auth migrations applied; `20261129105300_service_duration_minutes` is pending. The separate `jeevan_raksha_test` database has all three migrations applied.
- No initial clinic administrator account has been created. Do not provision one or apply the pending development migration without explicit authorization.

## Proposed technical decisions

These are recommendations, not implementation authorization:

1. **Architecture:** feature-oriented App Router application with server-only domain/service modules for appointments, availability, calendar conversion, reports, and settings.
2. **Overlap protection:** PostgreSQL GiST exclusion constraint over half-open appointment timestamp ranges for `PENDING`, `CONFIRMED`, and `CHECKED_IN`, with server-side schedule validation as an additional layer.
3. **Authentication:** one provisioned admin, Argon2id password hash, no signup, and opaque database-backed sessions. The raw random session token is held only in an HTTP-only cookie; PostgreSQL stores its SHA-256 hash for revocation and expiry enforcement.
4. **Calendar conversion:** choose a maintained library after checking compatibility, maintenance, coverage range, timezone handling, and known-date round trips; isolate it behind an adapter. Do not reuse the reference's hand-coded date table.
5. **Patient identity:** no auto-merge based only on phone number; patient records remain operational records without login.

## Implemented Phase 4 decisions

- Prisma 7.10.1 with the `prisma-client` generator and `@prisma/adapter-pg` is used with the existing Next.js 16 / TypeScript setup. Generated client files are recreated by project scripts and are not committed.
- Appointment intervals are persisted as canonical Gregorian `timestamptz(3)` instants (`startAt`/`endAt`). Prisma PostgreSQL adapter sessions use UTC so timestamp serialization preserves absolute instants; clinic-local date and wall time are derived/formatted in `Asia/Kathmandu`. Storing duplicate writable date/time fields was rejected to avoid inconsistent representations. Recurring working hours use clinic-local PostgreSQL `time(0)`.
- A PostgreSQL GiST exclusion constraint blocks overlaps for `PENDING`, `CONFIRMED`, and `CHECKED_IN` appointments. `REJECTED` is included in the status enum to preserve the established business rules. Cancelled, rejected, completed, and no-show appointments release intervals.
- Phase 7.2 owner request adds per-service appointment duration. `Service.durationMinutes` is nullable so existing services inherit `ClinicSettings.defaultAppointmentDurationMinutes`; each created appointment snapshots the selected effective duration. The additive migration `20261129105300_service_duration_minutes` was applied to `jeevan_raksha_test` after explicit approval and remains unapplied to development.
- Existing `WorkingHours` supports one open/close interval per weekday. Phase 7.2 configures that one range and closed days; multiple ranges would require a separate schema decision and are not added implicitly.
- Phase 7.2 settings writes and public booking submissions share a PostgreSQL advisory transaction lock. This prevents a submission from validating against stale availability while a service, schedule, block, or booking toggle change commits.
- New blocked periods cannot overlap PENDING, CONFIRMED, or CHECKED_IN appointments, and weekly schedule changes are rejected if they exclude any existing future reserved appointment. Duration edits affect only future bookings because existing appointment durations are snapshots.
- Phase 7.3 dashboard status cards use all-time persisted counts; today's count is separately bounded to the clinic-local date and includes all statuses. The upcoming list is capped at eight future PENDING, CONFIRMED, or CHECKED_IN appointments. A separate no-show metric avoids folding it into cancelled/rejected counts.
- Phase 7.3 calendar uses Sunday-first weeks, a six-week month range, and Asia/Kathmandu midnight boundaries. Calendar-wide query results contain only appointment instants/statuses; patient name, service, and booking reference are fetched only for the selected date. BS conversion range limitations do not hide AD calendar dates.
- The seed is guarded by `NODE_ENV=development`, only permits local PostgreSQL hosts, rejects production-named databases, does not create user or patient data, keeps booking disabled, inserts closed weekly hours, and labels its inactive example service as development-only. Its 30-minute setting is a development seed value, not a production default.
- Phase 6 adds public service, availability, and appointment APIs with a responsive booking flow. Phases 7.1–7.3 add protected appointment operations, clinic settings, dashboard, and calendar. Phase 7.4 Steps 2–3 add patient search/list pagination and patient details with appointment history scoped only by patient ID, ordered by scheduled start time newest first. Step 4 adds aggregate-only reports, filtered by inclusive Kathmandu-local dates of appointment start time and capped at 366 days. Reports include zero-count statuses and services where practical; no patient or appointment-level data is returned.
- `nepali-date-converter` is wrapped in a strict date-only adapter. Known AD/BS conversions and both supported range boundaries are tested; dates outside BS 2000–2090 are rejected. No reference HTML date table is used.

## Implemented Phase 5 authentication decisions

- Use the maintained `argon2` package with Argon2id for the sole Doctor/Clinic Admin credential.
- Create database-backed sessions using 256-bit random opaque tokens; store only SHA-256 token hashes. Sessions have an 8-hour absolute lifetime, are individually revocable, and all active sessions are revoked on password change.
- Session cookies are HTTP-only, SameSite=Lax, scoped to `/`, and Secure in production. No authentication token is stored in browser storage.
- Count failed password checks under HMAC-hashed account and IP keys. Five failures within 15 minutes block the exhausted key for 15 minutes. Key updates use PostgreSQL advisory transaction locks; successful authentication clears current account/IP counters.
- The login action reads `x-real-ip`, falling back to the first `x-forwarded-for` value. Production hosting must overwrite/sanitize these headers at a trusted proxy; the account-key limiter remains independent.
- The one-time initial-admin CLI requires explicit environment inputs, serializes provisioning with a PostgreSQL advisory lock, rejects setup when any user exists, and never prints credentials. No public registration, staff, or patient auth exists.
- Protect the admin page layout, password/logout server actions, and the admin session API on the server. Authentication audit events omit passwords, raw session tokens, raw email/IP, and credential values.
- Create migration `20261127163000_admin_auth`; it was applied and verified on the local development and disposable test databases after explicit approval.
- Password recovery, MFA, secret rotation, audit retention, and production bootstrap operations remain owner/deployment decisions.

## Implemented Phase 6 booking decisions

- Approved workflow update: public bookings use a modal, BS-only calendar with tomorrow and the following day selectable, no service selection, and the clinic-wide interval for all new appointments. Static public services are deferred to a separate phase. The admin Service editor and records remain preserved, but activation and duration overrides do not affect public availability.

- Slot starts advance by the configured appointment duration, as explicitly approved by the owner. There is no separate slot-step setting.
- The public form offers active persisted services, requires patient full name and phone, accepts optional email, and does not request address or scan/reason text. No patient account is created. Clinic offerings and descriptions must be verified before an authorized admin enables them for public booking.
- Availability is generated and recalculated on the server from working hours, blocked periods, active appointments, configured duration, and optional lead/horizon settings. The UI never fabricates slots.
- A request creates only a `PENDING` appointment. The success page verifies the opaque reference and reports current status without patient contact details. Confirmation remains a manual admin action; pending appointments do not expire.
- A UUID `Idempotency-Key` makes retries of the same request return the original appointment; changing the payload under the same key is rejected. Reference values are keyed and do not expose the idempotency key.
- Public service reads, availability lookups, and submissions are rate-limited (120, 120, and 10 respectively per 15-minute window). HMAC identifiers use separate public-booking scopes and store no raw IP. The existing `AdminLoginRateLimit` table is reused without schema changes; deployment must sanitize client-IP headers at a trusted proxy.
- BS dates use `YYYY-MM-DD` entry and Gregorian dates use the native date control. The server validates/round-trips both and returns both representations; no BS date is persisted.

## Owner questions — resolve before relevant implementation

### Public content verification

1. Is the clinic's approved public name bilingual, and is the Devanagari spelling exactly as in the HTML?
2. Please verify the doctor's public name, “Senior Consultant Radiologist” title, and MBBS/MD credentials.
3. Please verify address, “west of the Eye Hospital” directions, phone number, opening hours (every day, 8 AM–8 PM), Facebook URL, and map link.
4. Which scan/service offerings may be shown publicly? The HTML explicitly says its example service list should be confirmed. Are any real doctor/clinic photographs approved for use?

### Booking and schedule policy

5. What appointment duration should be used for initial configuration? Owner approved slot starts advancing by that configured duration; the initial clinic value remains to be set by an authorized representative.
6. What recurring opening hours and weekly closures apply? Are split shifts, breaks, and date-specific special hours/closures needed?
7. How far ahead can a patient book? What minimum lead time, same-day cutoff, and past-date behavior apply? The source's 60-day window is not treated as approved.
8. What should happen when admin changes duration or availability while pending/confirmed bookings exist? Recommended: never silently alter or invalidate an existing reservation; require preview and an explicit resolution.
9. Which verified services may be made active for public booking? The current flow lists only active persisted services and uses a UUID idempotency key for safe retries; it does not collect free-text scan/reason information.
10. Should patients receive any acknowledgement (email/SMS/WhatsApp), or should the success page only state that the request is pending? Do not assume an external messaging integration.

### Patient data, operations, and deployment

11. The current request requires full name and phone and allows optional email; it does not collect address or scan/reason details. Confirm that this is the minimum necessary and approve the privacy/consent wording before launch.
12. What patient/appointment retention and deletion or anonymization policy applies? Are there local privacy, hosting, backup, or data-residency requirements the clinic must follow?
13. Who will operate the one-time admin setup and credential recovery process, and is MFA required? CLI bootstrap is implemented; recovery and MFA remain undecided.
14. What hosting/domain/deployment environment is planned, and who will own database backups, monitoring, and incident response?

## Approved Phase 7.1 status policy

- `PENDING` → `CONFIRMED` / `REJECTED` / `CANCELLED`.
- `CONFIRMED` → `CHECKED_IN` / `CANCELLED` / `NO_SHOW`.
- `CHECKED_IN` → `COMPLETED`.
- `REJECTED`, `CANCELLED`, `COMPLETED`, and `NO_SHOW` are terminal. No reopening or correction path is implemented; any future correction requires separate authorization and an audit record.
- Only a confirmed appointment may be manually marked `NO_SHOW`, and only at or after 15 minutes past its scheduled start. A checked-in appointment cannot become no-show; no-show is never automated. The time comparison uses the canonical instant, and clinic-local interpretation/display uses `Asia/Kathmandu`.
- Each status update is compare-and-set against the appointment status the admin saw and is committed with its audit row in one transaction.

## Decision log

| Date | Decision | Status |
|---|---|---|
| 2026-11-27 | Design reference is the supplied Downloads HTML; keep it outside the repository and treat its factual claims as unverified. | Recorded |
| 2026-11-27 | Owner approved Phase 1 architecture and authorized Phase 2 setup/foundation only. | Recorded |
| 2026-11-27 | Phase 2 uses Next.js 16.4.6, React 19.3.0, Tailwind CSS 4.3.3, TypeScript 5.x, npm, shadcn/ui Radix, Lucide React, Zod 4, date-fns 4, and date-fns-tz 3. ESLint 9 is retained to match the current Next.js plugin peer range despite its deprecation notice. | Implemented; see package manifest |
| 2026-11-27 | No public clinic claims/content are published in the foundation; the homepage contains verification placeholders. | Recorded |
| 2026-11-27 | Admin UI initially existed only as an unmounted shell; Phase 5 superseded this by adding a protected overview/security route and separate sign-in route. | Historical; superseded |
| 2026-11-27 | Phase 3 keeps clinic description, doctor profile/credentials/photo, services, address, phone, email, hours, map, and production domain in one content configuration with verification flags; all those profile fields remain unverified. | Implemented |
| 2026-11-27 | Public SEO defaults to `noindex, nofollow`; canonical URLs remain omitted until an HTTPS production domain is verified. Indexing is controlled centrally and remains disabled. | Implemented |
| 2026-11-27 | Booking pages are presentation-only. No slot data, personal-data form, request submission, confirmation, or fake success state is shown. | Implemented |
| 2026-11-27 | No approved clinic or doctor photographs were supplied; no clinic-specific image is published. Approved local images may be enabled through the central content configuration. | Recorded |
| 2026-11-27 | Phase 4 implements Prisma/PostgreSQL persistence only: schema, migration, repositories, seed, and tests. No auth, public booking API, or availability behavior is added. | Implemented |
| 2026-11-27 | PostgreSQL enforces blocking appointment overlaps with a GiST exclusion constraint on half-open UTC instant ranges for pending, confirmed, and checked-in statuses. | Initial migration applied and verified on both local databases; 23 integration/validation tests passed, including concurrency checks on the disposable test database |
| 2026-11-27 | Database uses Prisma 7.10.1 and `@prisma/adapter-pg`; `startAt`/`endAt` are canonical UTC instants and clinic-local schedule interpretation uses `Asia/Kathmandu`. | Implemented |
| 2026-11-27 | Owner approved opaque database-backed admin sessions, 8-hour absolute expiry, five failed attempts per account/IP in 15 minutes, and 15-minute blocks. The auth migration was first applied to the disposable test database, then separately approved for development. | Implemented; both local databases |
| 2026-11-27 | Phase 5 uses Argon2id and revocable database sessions instead of Auth.js/JWT; one-time CLI bootstrap prevents duplicate initial administrators. | Implemented and tested |
| 2026-11-27 | `20261127163000_admin_auth` was applied to the local development and disposable test databases after explicit approval. | Verified |
| 2026-11-27 | Owner approved slot starts advancing by the configured appointment duration; no separately configurable slot step. | Implemented in Phase 6 |
| 2026-11-27 | Phase 6 public booking uses maintained BS/AD conversion, server-side availability, idempotent PENDING submissions, and public rate limits; no schema migration was needed. | Implemented; test only on `jeevan_raksha_test` |
| 2026-11-27 | Owner approved the Phase 7.1 status matrix and manual NO_SHOW rule: only CONFIRMED, at least 15 minutes after start, never after check-in; terminal states cannot reopen. | Implemented in Phase 7.1 |
| 2026-11-27 | Phase 7.1 provides protected search/filter/pagination, Kathmandu AD/BS appointment display, and transactional audited status changes with stale-state protection; no migration is required. | Implemented; test database only |
| 2026-11-29 | Owner requested appointment duration per service. Existing service rows retain NULL and inherit the clinic default; future appointments snapshot their effective duration. | Migration `20261129105300_service_duration_minutes` created; pending on development |
| 2026-11-29 | Owner approved applying `20261129105300_service_duration_minutes` to `jeevan_raksha_test` only. | Applied and verified on test database; pending on development |
| 2026-11-29 | Phase 7.2 settings manage services, duration overrides, one weekly time range per weekday, blocked periods, and public booking enablement. All meaningful changes are audited; settings writes serialize with public booking submissions. | Implemented; no development migration applied |
| 2026-11-29 | Phase 7.4 Step 2 adds an authenticated, searchable, bidirectionally paginated patient list with appointment counts. Existing patients are not merged by phone; no schema change is required. | Implemented; integration tests use `jeevan_raksha_test` |
| 2026-11-29 | Phase 7.4 Step 3 adds protected patient details and bounded appointment history scoped by patient ID, with Kathmandu AD/BS display. | Implemented; no schema or migration change |
| 2026-11-29 | Phase 7.4 Step 4 adds server-aggregated appointment reports for bounded Kathmandu-local start-time ranges. | Implemented; aggregate-only output; no schema or migration change |
| 2026-11-29 | Owner approved public booking fields of full name, phone, address, and scan/reason; public email input is removed, historical email remains, address is nullable for existing patients, and reason uses the existing appointment note. | Implemented; `20261129120000_patient_address` created for review and not applied to either database |
| Pending | Verified public service offerings and appointment duration, lead time/horizon, schedule, privacy, and deployment policies | Owner/authorized clinic representative confirmation required |
| Pending | Booking, availability, privacy, and deployment choices above | Owner approval required |
