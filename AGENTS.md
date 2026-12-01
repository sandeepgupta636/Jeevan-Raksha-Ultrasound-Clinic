# Jeevan Raksha Clinic — AI Development Rules

These rules apply to all work in this repository.

## Project and scope

- Read `docs/PROJECT_SPEC.md`, `docs/DATABASE_DESIGN.md`, `docs/DECISIONS.md`, and `docs/IMPLEMENTATION_PROGRESS.md` before changing the related feature.
- Treat `C:\Users\Dell I7\Downloads\jeevan-raksha-website.html` as the initial visual reference. It is not part of this repository. Preserve its clinic identity and visual direction unless the product owner approves a change.
- Do not overwrite or delete existing work without explaining why. Keep changes scoped to the requested feature.
- Do not implement beyond the currently approved phase. Ask for approval before moving past the analysis and foundation phase.
- Keep clinic claims, doctor credentials, addresses, contact details, service descriptions, hours, and public profile content unpublished until an authorized clinic representative verifies them.

## Product and business invariants

- There is one Doctor/Clinic Admin login type. Do not add staff accounts, staff permissions, patient login, patient registration, or patient accounts.
- Public bookings are created as `PENDING`; only the doctor/admin may confirm or reject them. Never automatically confirm or expire a pending appointment.
- A pending appointment reserves its interval indefinitely until an authorized action changes its status.
- Rejected and cancelled appointments do not reserve time. Confirmed and pending appointments must not overlap.
- Appointment duration is configurable in minutes by the doctor/admin. Never hardcode a fixed duration.
- Persist appointment instants/dates canonically in Gregorian time and render BS/AD representations through a reliable, maintained conversion solution.
- Use `Asia/Kathmandu` for clinic schedules, availability, appointment validation, and display.
- Generate and validate appointment availability on the server. Protect against simultaneous overlapping bookings with database-level integrity, not just frontend checks.
- Never rely on client validation or UI visibility as authorization. Protect admin pages, APIs, server actions, and sensitive data operations on the server.
- Do not use fake dashboard metrics, mock bookings presented as real, or success-shaped fallbacks.

## Engineering and safety

- Use the approved stack in `docs/PROJECT_SPEC.md`; keep TypeScript strict and use existing project patterns.
- Keep business rules out of presentation components. Validate external input with Zod on the server and use shared schemas where appropriate.
- Hash the sole admin credential with Argon2id. Keep secrets and database credentials in environment variables; never expose them to client bundles or commit them.
- Minimize collection and exposure of patient contact and health-related information. Avoid logging booking contents, credentials, or tokens.
- Surface actionable errors and provide loading, empty, success, and error states. Do not swallow errors or silently accept invalid input.
- Make public and admin experiences responsive and accessible, including keyboard navigation, labels, focus visibility, and reduced-motion behavior.
- Add focused tests for introduced or fixed behavior. Run the smallest relevant test, lint, type-check, or build command and report results accurately.
- Update the relevant project documentation whenever requirements, architecture, schema, or decisions change.
- Do not add dependencies without need. Check package and runtime compatibility before installing.

## Workflow

1. Inspect the existing implementation and relevant documentation before editing.
2. Confirm ambiguities that affect business behavior or data handling with the product owner.
3. Implement a focused change using repository conventions.
4. Validate the exact behavior changed; do not claim unrun checks passed.
5. Update `docs/IMPLEMENTATION_PROGRESS.md` and any directly affected documentation.
