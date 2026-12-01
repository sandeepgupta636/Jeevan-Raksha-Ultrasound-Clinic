# Jeevan Raksha Ultrasound Clinic

Responsive public website for Jeevan Raksha Ultrasound Clinic with a secured single Doctor/Clinic Admin experience.

> **Current state:** Phases 1–7.3 and Phase 7.4 Steps 2–4 are complete, including the protected patient list/details/history and aggregate appointment reports. Clinic profile details remain unverified and withheld. Every public page is `noindex, nofollow`. New bookings remain pending for manual review. Integration tests use only the separate disposable test database.

## Design reference

The initial reference is `C:\Users\Dell I7\Downloads\jeevan-raksha-website.html`. It remains outside this repository and was not modified. The foundation preserves its teal/navy palette, amber action color, bilingual wordmark, and typography direction. Public clinic claims and service details remain unpublished pending clinic verification.

## Stack

- Next.js 16.4.6 App Router, React 19.3.0, strict TypeScript
- Tailwind CSS 4.3.3, shadcn/ui (Radix), Lucide React
- PostgreSQL, Prisma 7.10.1, and `@prisma/adapter-pg`
- Argon2id password hashing with opaque database-backed admin sessions
- Zod 4 for environment and server-input validation
- date-fns 4 and date-fns-tz 3 for date utilities and `Asia/Kathmandu` formatting
- `nepali-date-converter` for validated BS/AD date conversion (BS 2000–2090 data range)
- Vitest for input validation and PostgreSQL integration tests
- `next/image` for future approved local clinic photography
- npm with `package-lock.json`

Auth.js is not used: the approved design uses opaque, individually revocable database sessions. React Hook Form and Recharts remain future needs for admin workflows and reporting; the public booking flow uses accessible native form controls.

## Prerequisites

- Node.js 20.9.0 or later (Next.js 16.4.6 requirement)
- npm

## Install and run

```powershell
npm ci
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
# Edit the ignored .env and set DATABASE_URL and a cryptographically random AUTH_SECRET.
npm run dev
```

Visit `http://localhost:3000`. The sample `.env` values are placeholders and will not connect to a real database. Set `AUTH_SECRET` to a unique locally generated cryptographic random value of at least 32 characters for admin login and rate-limit key hashing (for example, generate it with Node's `crypto.randomBytes(32)`). Do not use the example placeholder. Prisma generation runs before typecheck/build/test and requires `DATABASE_URL` to be present in `.env` or the environment; generation does not connect to PostgreSQL. Never commit `.env` or expose secrets via `NEXT_PUBLIC_*`.

## Quality checks

```powershell
npm run lint
npm run typecheck
npm run build
npm test
```

PostgreSQL migration commands:

```powershell
npm run db:generate
npm run db:migrate:dev
npm run db:migrate:deploy
npm run db:migrate:status
npm run db:studio
```

Configure `TEST_DATABASE_URL` to the separate, disposable `jeevan_raksha_test` database and ensure the migrations are applied there. `npm test` and `npm run test:db` verify the database name before making any test writes; the integration test suite never uses `DATABASE_URL` for writes. Database integration tests skip explicitly when `TEST_DATABASE_URL` is unset.

Three migrations exist. The initial database and admin-auth migrations are applied to development; `20261129105300_service_duration_minutes` is pending there. All three migrations are applied to the separate `jeevan_raksha_test` database. Migration status was checked read-only; do not apply the pending development migration without explicit approval.

## Initial doctor/admin account

There is no signup route or default password. After the approved auth migration has been applied to the intended database, set `DATABASE_URL` to that database and run the one-time CLI. The CLI refuses to create an administrator if any user already exists.

No initial clinic administrator account has been provisioned. Phase 7.4 provides a protected patient list and detail/history pages plus aggregate-only appointment reports. Report output does not contain individual appointment or patient data.

For PowerShell, enter the password through a hidden prompt rather than putting it in a command or `.env`:

```powershell
$env:ADMIN_SETUP_NAME = Read-Host "Admin name"
$env:ADMIN_SETUP_EMAIL = Read-Host "Admin email"
$securePassword = Read-Host "Admin password (12+ characters)" -AsSecureString
$passwordBuffer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($securePassword)
try {
  $env:ADMIN_SETUP_PASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($passwordBuffer)
  npm run auth:setup-admin
} finally {
  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($passwordBuffer)
  $securePassword.Dispose()
  Remove-Item Env:\ADMIN_SETUP_NAME, Env:\ADMIN_SETUP_EMAIL, Env:\ADMIN_SETUP_PASSWORD -ErrorAction SilentlyContinue
}
```

The CLI never prints credentials. Use the same ignored, protected environment configuration for local development; do not run setup against production without the clinic's approved deployment procedure.

Before provisioning, the CLI verifies that the configured URL and PostgreSQL-reported target identify the local `jeevan_raksha` development database, then requires typing `jeevan_raksha` at an interactive confirmation prompt. It refuses non-interactive execution and any test, remote, or mismatched database target.

Development-only seed:

```powershell
$env:NODE_ENV = "development"
npm run db:seed
```

The seed also requires a local database host and rejects production-named databases. It inserts only closed weekly hours, booking-disabled development settings, and an inactive service labeled as sample data. It does not create an admin user or patient records.

## Project structure

- `src/app/(public)/` — Home, About, Doctor, Services, Contact, booking form, and booking-reference status routes.
- `src/app/api/services/`, `src/app/api/availability/`, and `src/app/api/appointments/` — public, rate-limited service, availability, and booking endpoints.
- `src/app/` — metadata, design tokens, loading and error UI.
- `src/components/public/` — responsive public header and footer.
- `src/components/shared/` — reusable section headings.
- `src/components/admin/` — admin shell, sign-in/password forms, protected appointment list/status controls, and clinic settings forms.
- `src/components/ui/` — shadcn/ui button, card, badge, input, and textarea primitives.
- `src/lib/config/clinic-content.ts` — centralized clinic/doctor/service/contact fields; unverified fields are withheld.
- `src/lib/config/seo.ts` — centralized noindex policy and conditional canonical/metadata configuration.
- `src/lib/` — environment validation, utilities, timezone formatting, the BS/AD calendar adapter, and shared types.
- `src/server/db/` — server-only Prisma Client and bounded pagination helpers.
- `src/server/booking/` — server-side schedule availability, validation, idempotent booking persistence, public rate limiting, and safe API error mapping.
- `src/server/auth/` — server-only Argon2id, database sessions, login throttling, and admin provisioning services.
- `src/app/(auth)/admin/login/` — the sole admin sign-in route and action.
- `src/app/(admin)/admin/` — server-protected overview, security, appointment management, and clinic settings pages.
- `scripts/create-admin.ts` — one-time protected initial admin setup CLI.
- `src/server/patients/`, `src/server/appointments/`, and `src/server/settings/` — Zod validation, appointment listing/status transitions, service and availability settings, transactional audit logging, and typed server-side repositories.
- `prisma/` — Prisma schema, PostgreSQL interval/auth migrations, and development-only seed.
- `tests/` — validation, authorization, authentication, and PostgreSQL integration tests.
- `src/features/` — reserved for later approved feature/domain modules.
- `docs/` — project specification, database proposal, decisions, and implementation progress.

## Security and clinic content

Admin routes, server actions, and the admin session API require a valid server-managed session. Sessions use an HTTP-only SameSite=Lax cookie, expire absolutely after 8 hours, and are revocable. Five failed login attempts per account/IP within 15 minutes trigger a 15-minute block. Login and public booking rate limits use only the `x-real-ip` address; `x-forwarded-for` is ignored. In production, the trusted ingress proxy must remove and overwrite `x-real-ip` with the verified client address, and the application must not be directly reachable from the internet. Do not rely on arbitrary client-supplied forwarding headers. Password changes revoke all active sessions.

Public appointment submissions are limited to 16 KiB and oversized bodies are rejected before JSON parsing. The application adds `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and `X-Frame-Options: DENY` globally. Set `ENABLE_HSTS=true` in the production build environment only after confirming the deployed site is served over HTTPS; the setting is read when Next.js builds its configuration. Keep it unset for HTTP deployments.

Public booking is available only when clinic settings enable it and active services, working hours, and configured duration are present. The server recalculates availability at submission; `PENDING`, `CONFIRMED`, and `CHECKED_IN` reserve time, and pending requests never expire automatically. Slot starts advance by the configured appointment duration. New requests are idempotent and receive a verifiable reference; patients do not receive accounts. Public submission and availability requests are rate-limited. BS dates are entered as `YYYY-MM-DD`; dates outside the converter's supported range are rejected. Service names/descriptions and all clinic profile details must be verified by an authorized representative before public use.

Phase 7.1 provides an admin-only paginated appointment list with search, status/date filters, BS/AD display, and audited status actions. Phase 7.4 provides a protected patient list with name/phone/email search and bidirectional pagination, patient details and appointment history, and aggregate-only reports with inclusive Kathmandu-local appointment-start date filters (maximum 366 days). Search and report filters are submitted through authenticated server actions rather than added to URLs. Allowed appointment transitions are PENDING → CONFIRMED/REJECTED/CANCELLED, CONFIRMED → CHECKED_IN/CANCELLED/NO_SHOW, and CHECKED_IN → COMPLETED. REJECTED, CANCELLED, COMPLETED, and NO_SHOW are terminal. NO_SHOW must be manually selected for a confirmed appointment at least 15 minutes after its start; it is never automated. No patient portal, staff account, public registration, or automatic confirmation exists.
