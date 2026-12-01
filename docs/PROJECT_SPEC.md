# Project Specification

## Status and scope

This is the product and architecture specification. Phases 1–6 and Phases 7.1–7.3 are complete, including public booking, admin appointment management, clinic settings, dashboard overview, and appointment calendar. Phase 7.4 Steps 2–4 provide the protected patient list, patient details/history, and aggregate appointment reports. No initial administrator account has been created. Clinic-specific profile content remains unverified and withheld; public indexing is disabled. Migration `20261129105300_service_duration_minutes` is applied to the disposable test database but remains pending on development; use the updated schema only with a database that has this migration.

The design reference was supplied at `C:\Users\Dell I7\Downloads\jeevan-raksha-website.html`. It remains outside the repository and must not be modified without explicit owner approval.

## Product objective

Build one responsive Next.js application with:

1. A public clinic website: Home, About, Doctor profile, Services, Contact, appointment booking, and booking success.
2. One protected Doctor/Clinic Admin experience: secure login, overview, appointment management, calendar, availability, patient management, reports, and clinic settings.

There is exactly one login type: Doctor/Clinic Admin. Patients book directly from the public site and never receive accounts. Do not add staff accounts or permissions.

## Source design analysis

### Identity and visual language

- Brand displayed: **Jeevan Raksha Ultrasound Clinic**, with the Nepali rendering “जिवन रक्षा अल्ट्रासाउन्ड क्लिनिक”.
- Page title identifies “Jeevan Raksha Ultrasound Clinic, Lahan”.
- The visual identity is a calm, clinical teal/navy palette with warm amber calls to action and pale blue-green surfaces.
- CSS custom properties include navy `#07222b`, teal/brand `#0b4a5a`, brighter teal `#58d6c2`, CTA amber `#f2b84b`, pale background `#f4f8f9`, white surfaces, and dark blue-gray text.
- Typography uses Bricolage Grotesque for headings, Instrument Sans for body text, and Noto Sans Devanagari for the Nepali brand line, with system fallbacks.
- The page includes light/dark theme CSS, safe-area spacing, focus outlines, reduced-motion handling, sticky navigation, and a fixed mobile action bar.
- The hero art is hand-authored inline SVG showing ultrasound equipment and a doctor; the doctor profile uses an explicitly labeled illustrative portrait placeholder. No external clinic photography is embedded.

### Layout, navigation, and sections

- Sticky dark header with bilingual clinic identity and links to About, Doctor, Facilities, and Services; primary “Book appointment” action.
- Three-slide hero carousel with clinic headline, doctor claim, and opening-hours/location claim; arrows and dots.
- Three-item information strip for hours, address, and phone.
- About section with a short introduction and fact panel.
- Doctor card with name, role, qualifications, summary, placeholder illustration, and chips.
- Facilities cards and a Services section with a featured ultrasound service and a list of example scan types.
- Dark Contact section with booking/call/directions actions and address, hours, and Facebook link.
- Footer includes a medical-examination disclaimer.
- On small screens navigation links are hidden, content stacks vertically, sections tighten spacing, and a fixed bottom bar offers booking and calling.
- Booking is a native `<dialog>` containing a hand-built BS calendar, time choices, patient details, and SMS/WhatsApp/copy-message actions.

### Existing booking behavior and limitations

The HTML is a static client-side marketing page, not an appointment-management application:

- It has no server, database, authentication, authoritative availability, or persisted booking request.
- Selecting “Send by SMS” or “Send by WhatsApp” creates a message draft; a request is sent only if the visitor completes the action in their messaging application. Copy-message is a fallback. There is no booking-success confirmation from the clinic.
- The calendar conversion is implemented with hard-coded BS month lengths for 2083–2089 and a fixed Gregorian epoch (`14 April 2026`), rather than a maintained conversion package. The range and conversion must not be reused as authoritative.
- It advances by 20-minute increments, assumes 8 AM–8 PM, uses a 60-day forward window, and applies client-side “today” time checks. These are fixed frontend behaviors, not approved availability rules; replace them with server-generated, admin-configurable availability.
- No request is reserved in the current HTML. The production system must make the backend booking request authoritative and reserve a valid selected interval as `PENDING`.
- The existing form requests full name, phone, address, and scan/reason; required fields and data retention need owner/privacy approval.
- The source lists example examination categories (abdomen, pelvic, pregnancy, thyroid/neck, soft tissue/breast). The source itself says to confirm them with the clinic before sharing. They are not verified offerings and must not be published as facts without approval.

### Reuse and improvement

Preserve the palette, bilingual identity treatment, typography direction, dark hero, amber booking CTA, card-based sections, responsive stacking, mobile booking/call actions, focus visibility, reduced motion, and reassuring radiologist-led visual tone where accurate.

Rebuild as accessible reusable React components and semantic page sections. Use the SVGs as design direction only; review attribution/licensing and optimize or replace complex hand-authored art as appropriate. Do not claim that the placeholder is the doctor's actual portrait. Keep admin dashboard visual treatment coherent but distinct enough for efficient daily operations.

Replace the static modal/message-draft flow with an accessible booking route or dialog backed by server-side availability and persisted bookings, followed by an explicit success state that accurately says the request is pending—not confirmed. Add clear loading, empty, success, validation, and failure states.

## Confirmed appointment invariants

These are fixed:

1. Appointment duration is custom and configurable in minutes by the doctor/admin; do not hardcode a fixed duration.
2. Every new public booking starts as `PENDING`.
3. The doctor/admin manually confirms or rejects; there is no auto-confirmation.
4. Support BS and Gregorian AD date display and selection.
5. Pending appointments never expire automatically.
6. A pending appointment reserves its selected interval indefinitely until doctor/admin action.
7. Rejected or cancelled appointments release their intervals when appropriate.
8. Store appointment date/time canonically in Gregorian form; display BS/AD via reliable conversion.
9. Clinic timezone is `Asia/Kathmandu`.
10. Validate availability on the server and prevent duplicate or overlapping bookings, including simultaneous requests.

`PENDING`, `CONFIRMED`, and `CHECKED_IN` reserve time; `REJECTED`, `CANCELLED`, `COMPLETED`, and `NO_SHOW` do not. Admin status changes follow the owner-approved transition policy below; terminal statuses cannot be reopened.

### Approved admin appointment transitions

- `PENDING` → `CONFIRMED`, `REJECTED`, or `CANCELLED`.
- `CONFIRMED` → `CHECKED_IN`, `CANCELLED`, or `NO_SHOW`.
- `CHECKED_IN` → `COMPLETED`.
- `REJECTED`, `CANCELLED`, `COMPLETED`, and `NO_SHOW` are terminal. No correction/reopening action is implemented.
- `NO_SHOW` is manually triggered only for a `CONFIRMED` appointment at or after 15 minutes past its scheduled start instant. It is not available after check-in and is never automated. Instants are compared canonically; clinic-local display and interpretation use `Asia/Kathmandu`.
- Every status change and its `AuditLog` record commit in one transaction. The submitted expected status is compared atomically so stale or concurrent actions cannot overwrite a newer transition.

## Functional requirements

### Public experience

- Home, clinic/about, doctor profile, services, contact, and booking/success views.
- Use clinic data from an approved editable source; do not invent, infer, or publish unverified claims.
- Responsive, accessible presentation; external contact/map links must be verified before publication.
- Public booking form has no patient authentication or account creation.
- New public booking requests collect full name, phone, address, and scan/reason for visit; email is not part of the public booking input. Existing nullable email data is retained.
- Patient address is nullable for historical records. Public booking stores the per-appointment scan/reason in the existing appointment note field.
- Server validates request data, clinic-local appointment interval, configured duration, working availability, booking horizon, and conflicts.
- On valid submission, persist a `PENDING` appointment and show an explicit success page with reference/details appropriate to the approved privacy policy. Do not claim confirmation.
- Prevent duplicate submissions with a UUID idempotency key; equivalent retries return the stored request, while reuse with a changed payload is rejected.
- Rate-limit public service, availability, and submission requests. Keep patient details and idempotency keys out of logs and URLs.

### Doctor/Clinic Admin

- One admin login with Argon2id password hashing; no public signup and no staff roles.
- Use opaque, random, database-backed sessions. Store only a one-way hash of each session token; set the browser token in an HTTP-only, SameSite=Lax cookie that is Secure in production. Sessions expire absolutely after 8 hours, support revocation, and are revoked when the password changes.
- Limit five failed attempts per account/IP within 15 minutes; block an exhausted key for 15 minutes. Keyed hashes, not raw email/IP, are stored for rate limiting. Production must supply client IP only through proxy-controlled, overwritten headers.
- Provide login, logout, and secure password change. Provision the first administrator only through the protected one-time CLI; there is no public registration endpoint or default password.
- Every admin page, server action, API, and sensitive operation has server-side authentication and authorization checks.
- Record important authentication changes without logging passwords, session identifiers, tokens, raw rate-limit identities, or credential values.
- The protected dashboard derives today's all-status appointment count and all-time counts for pending, confirmed, checked-in, completed, cancelled/rejected, and no-show appointments from persisted records. Its upcoming list is limited to the next eight pending, confirmed, or checked-in appointments. All-time versus today's metrics are labeled; no hardcoded fake statistics are shown.
- Phase 7.1 provides a protected, paginated appointment list with search and status/date filters; date filtering and AD/BS display use `Asia/Kathmandu`. Search terms are submitted without placing patient identifiers in page URLs. Details include booking reference, patient name/phone, service, appointment time, and duration.
- Appointment management supports review and deliberate status changes using the approved matrix above. Record who changed what and when; terminal statuses cannot be reopened.
- The protected calendar provides month, week, and day views, with Gregorian AD and converted BS date selection/display. Appointment intervals are queried using Asia/Kathmandu day boundaries; calendar grids use a Sunday-first six-week month and Sunday-through-Saturday week. A selected date displays its appointments and statuses; broader calendar queries do not return patient-identifying details.
- Availability management supports recurring clinic-local hours, date-specific closures/overrides, and an admin-configurable appointment duration. Slot generation and validation are server-side.
- Phase 7.2 settings will support per-service duration overrides, with the clinic-configured duration as fallback for existing services without an override. The current weekly-hours model supports one time range per weekday; multiple ranges are not supported.
- Clinic settings provide service CRUD-by-create/edit and activation/deactivation, weekly working hours, blocked periods, booking enablement, calendar preference, and lead/horizon configuration. Only verified service details should be activated for public booking.
- Updating an appointment duration does not alter existing bookings; appointments keep their stored duration. Changes to weekly hours that exclude an existing future reservation and blocked periods overlapping reservations are rejected. Booking submissions serialize against settings writes and revalidate current settings.
- Patient management is operational record management only, not a patient portal or account system.
- Reports use actual data and exclude or aggregate patient-identifying details unless the admin specifically needs them.
- Clinic settings control verified public content and appointment/availability settings. Changes must be validated and auditable.

## Public publishing and SEO controls

- Clinic/doctor/service/contact data lives in `src/lib/config/clinic-content.ts`; content fields carry an explicit verification flag. Unverified values are not rendered.
- The public pages and page-specific Open Graph metadata use one centralized SEO configuration in `src/lib/config/seo.ts`.
- Indexing defaults to disabled (`noindex, nofollow` for search engines and bots). Canonical URLs are omitted until the production domain is verified and configured.
- No medical structured data, ratings, testimonials, clinic photography, or unsupported medical claims are generated.
- Only verified local images under the approved public image directory may be rendered with `next/image`. No approved clinic/doctor images are currently present.
- The booking route exposes persisted active services and server-generated availability only when booking is enabled and schedule data exists. The booking form creates `PENDING` requests; the success route verifies the reference and never claims confirmation.

## Proposed architecture

- **Next.js App Router** for public routes, protected admin routes, server-rendered pages, and server endpoints/actions.
- **React + strict TypeScript**, Tailwind CSS, shadcn/ui, and Lucide icons for presentation.
- **Feature-oriented modules** separate booking, availability, appointments, patients, admin, reports, settings, and clinic content.
- **Server-side domain/services layer** owns timezone conversion, availability calculation, booking validation, idempotency, rate limiting, and database transactions. UI components do not implement business rules.
- **PostgreSQL + Prisma** for persistence. Use Prisma migrations, including reviewed SQL for database constraints not expressible in Prisma's schema.
- **Server-managed admin authentication** uses Argon2id, a high-entropy opaque session cookie, hashed session tokens in PostgreSQL, and database revocation. Auth.js/JWT sessions were not selected because the approved design requires individually revocable server-side sessions.
- **Zod** validates inbound payloads and environment variables; **React Hook Form** provides client-side form ergonomics without replacing server validation.
- **date-fns** handles date utilities; `nepali-date-converter` is wrapped by `src/lib/calendar/bs-ad.ts`. The adapter strictly validates dates and known-date round trips; the package supports BS years 2000–2090, with out-of-range dates rejected rather than approximated.
- **Recharts** renders reports from real aggregates.
- Prefer server components and server-only data access by default; mark client components only for interactive controls. Never pass secrets or unnecessary patient data to client code.

## Proposed folder structure

```text
.
├── AGENTS.md
├── README.md
├── docs/
│   ├── PROJECT_SPEC.md
│   ├── DATABASE_DESIGN.md
│   ├── IMPLEMENTATION_PROGRESS.md
│   └── DECISIONS.md
├── prisma/
│   ├── schema.prisma
│   ├── migrations/
│   └── seed.ts                  # optional; never seed a default password or fake bookings
├── scripts/
│   └── create-admin.ts          # protected one-time initial administrator setup
├── public/
│   └── images/                  # only approved, licensed assets
└── src/
    ├── app/
    │   ├── (public)/
    │   │   ├── page.tsx
    │   │   ├── about/page.tsx
    │   │   ├── doctor/page.tsx
    │   │   ├── services/page.tsx
    │   │   ├── contact/page.tsx
    │   │   ├── book/page.tsx
    │   │   └── booking/success/page.tsx
    │   ├── (auth)/admin/login/     # sign-in only; no registration
    │   ├── (admin)/admin/
    │   │   ├── layout.tsx
    │   │   ├── page.tsx
    │   │   └── security/page.tsx
    │   │   ├── appointments/
    │   │   ├── calendar/
    │   │   ├── availability/
    │   │   ├── patients/
    │   │   ├── reports/
    │   │   └── settings/
    │   ├── api/admin/session/route.ts
    │   ├── api/services/route.ts
    │   ├── api/availability/route.ts
    │   ├── api/appointments/route.ts
    │   ├── layout.tsx
    │   └── globals.css
    ├── components/
    │   ├── ui/                  # shadcn/ui components
    │   ├── public/
    │   ├── admin/
    │   └── shared/
    ├── lib/
    │   ├── auth/
    │   ├── db/
    │   ├── calendar/
    │   ├── validation/
    │   └── env.ts
    └── server/
        ├── auth/
        ├── booking/             # public availability and booking services
        ├── appointments/
        ├── availability/
        ├── patients/
        ├── reports/
        └── settings/
```

Final route grouping and API/server-action choices may be refined during scaffold, while preserving domain separation and authorization rules.

## Database design summary

The implemented schema and Mermaid ER diagram are documented in `docs/DATABASE_DESIGN.md`; Prisma models are in `prisma/schema.prisma`.

- `User`: sole doctor/clinic-admin identity only; no role variants, patient accounts, or staff accounts.
- `AdminSession`: revocable admin sessions storing only a SHA-256 token hash and absolute expiry.
- `AdminLoginRateLimit`: HMAC-hashed account/IP keys and failed-login counters; no raw identity values.
- `ClinicSettings`: checked singleton for `Asia/Kathmandu`, default appointment duration, optional lead/horizon, AD/BS display preference, and a booking-disabled default.
- `WorkingHours` and `BlockedPeriod`: recurring local wall-clock hours and absolute full/partial closure intervals.
- `Service`: inactive-by-default catalog entry with no duration override; clinic-configured duration remains authoritative.
- `Patient`: full name, indexed non-unique phone, historical optional email, nullable address, and timestamps.
- `Appointment`: opaque reference, patient/service relations, canonical `timestamptz` start/end, persisted duration, patient/admin notes, and pending/confirmed/checked-in/terminal statuses.
- `AuditLog`: actor/entity/JSON metadata structure for authentication and future administrative operations; authentication logs exclude credentials and raw account/IP values.

A PostgreSQL GiST exclusion constraint blocks overlapping half-open intervals for pending, confirmed, and checked-in reservations, including concurrent inserts. Cancelled, rejected, completed, and no-show appointments release intervals. No auto-expiration or auto-confirmation exists. Start/end instants are canonical; derive their Gregorian local date/time in `Asia/Kathmandu`. Phase 6 server services recalculate availability during submission and translate only the named exclusion conflict into a safe slot-conflict response.

## Technical risks and mitigations

### Concurrent/overlapping bookings

Two concurrent requests can both see a slot as open. A UI check or ordinary read-then-write transaction alone is insufficient. Phase 6 generates slots on the server, validates the selected start against the clinic-local schedule and current settings inside the booking transaction, and relies on the PostgreSQL exclusion constraint over half-open timestamp ranges for `PENDING`, `CONFIRMED`, and `CHECKED_IN` appointments as the final guard. Only the named exclusion conflict is translated into a clear slot-conflict response; other database errors remain errors. The disposable test database verifies concurrent booking submissions and independent overlapping inserts.

Changing appointment duration or availability after bookings exist can create conflicts or invalidate pending reservations. Preserve existing appointment intervals; preview and reject or explicitly resolve any settings change that overlaps reserved appointments. Require an audited admin decision. Exact edit behavior needs approval.

### BS/AD calendar correctness

Do not use the design's finite month table or approximate offset. The selected `nepali-date-converter` package is isolated behind a date-only adapter, strictly checks normalized inputs and round trips known dates, and rejects dates outside its BS 2000–2090 data. Keep canonical instants in Gregorian time, apply `Asia/Kathmandu` explicitly, and avoid parsing date-only strings as UTC instants. The public form offers an AD date control and BS `YYYY-MM-DD` entry; the server returns both date representations.

### Timezone and schedule behavior

Persist absolute timestamps and derive local calendar dates/times in `Asia/Kathmandu`. Treat recurring opening hours and exception dates as clinic-local wall time. Validate nonexistent/ambiguous local times generically even though Kathmandu does not currently observe daylight-saving time; use a timezone-aware approach and avoid server-local timezone assumptions.

### PII and health-related data

Booking names, phone numbers, addresses, and scan/reason details are sensitive. Confirm necessity, public privacy notice/consent, retention/deletion, admin access, backups, logs, and applicable Nepali privacy/legal requirements before production. Restrict payloads and reports to necessary fields; do not put patient details in URLs or analytics.

### Unverified clinic content

The design includes factual claims, external contact links, credentials, service examples, and hours. The design file is not independent verification. Obtain explicit owner approval for every public content field before launch.

### Authentication/bootstrap and recovery

Phase 5 implements one-time CLI provisioning, Argon2id verification, opaque database sessions, five-failure account/IP rate limits, server-side page/action/API protection, logout, password changes, and minimized audit events. The CLI requires explicit environment inputs, serializes the empty-user check with a database advisory lock, refuses to create a second administrator, and prints no credentials. Production recovery, MFA, secret rotation, and break-glass procedures remain owner/deployment decisions.

## Phased implementation plan

1. **Analysis and foundation (complete):** inspect design and repository; record product invariants, proposed architecture/data model, risks, and open decisions.
2. **Scaffold and technical validation (complete):** check core package compatibility; scaffold Next.js strict TypeScript/Tailwind/shadcn; configure environment validation, timezone utilities, layouts, and quality scripts. Database/Prisma wiring and calendar-library selection remain deferred until their feature phases.
3. **Public design system and content (complete):** create accessible responsive public routes and shared page components; keep all unverified clinic claims/assets withheld; default SEO to noindex and omit canonical URLs until domain verification.
4. **Database architecture and Prisma (complete):** relational schema, PostgreSQL-specific integrity migration, typed Prisma Client and server repositories, development-only seed, and database/validation tests. The initial migration is applied to development and test databases.
5. **Secure Doctor/Clinic Admin authentication (complete):** Argon2id credentials, one-time CLI provisioning, opaque database sessions, rate limiting, logout/password change, server-side protections, and auth tests. The auth migration was first tested on the disposable database and later applied to local development after explicit approval.
6. **Availability and public booking (complete):** server-generated availability from configured working hours, closures, existing reservations, and the configured duration; AD/BS conversion; public service/availability/booking APIs; idempotent PENDING submissions; safe reference verification; and responsive booking UI.
7.1 **Admin appointment management (complete):** protected appointment listing, search, filters, pagination, audited status actions, and the approved transition/no-show policy. No schema migration was required.
7.2 **Clinic settings (complete):** service management and per-service duration, weekly schedule, blocked periods, booking toggle, server validation, and audit logging. Migration `20261129105300_service_duration_minutes` is applied to `jeevan_raksha_test` and pending on development.
7.3 **Dashboard overview and calendar (complete):** persisted dashboard metrics, upcoming appointments, and protected month/week/day calendar with AD/BS support.
7.4 **Patient management and reports (in progress):** Steps 2–4 provide a protected searchable patient list, patient details, bounded patient-ID-scoped appointment history with BS/AD display, and aggregate-only appointment reports filtered by appointment start time in `Asia/Kathmandu`.
8. **Hardening and launch readiness:** Phases 8.1–8.5 (documentation/migration readiness, provisioning safety, targeted security hardening, calendar reliability review, and read-only production audit) are complete. Production launch is not ready; production database/migration operations, backup/restore, production admin provisioning, privacy/retention, clinic verification, and operational readiness remain unresolved.

## Questions requiring owner approval

See `docs/DECISIONS.md`. Do not silently choose rules affecting patient information, booking behavior, public claims, or admin operations.
