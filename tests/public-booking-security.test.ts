import { afterEach, describe, expect, it, vi } from "vitest";
import nextConfig from "../next.config";
import { POST as submitAppointment } from "../src/app/api/appointments/route";
import {
  MAX_PUBLIC_BOOKING_BODY_BYTES,
  readPublicBookingJson,
} from "../src/server/booking/http";
import { getClientIpAddress } from "../src/server/http/client-ip";
import { submitPublicBooking } from "../src/server/booking/service";

vi.mock("@/server/booking/rate-limit", () => ({
  PublicBookingRateLimitError: class PublicBookingRateLimitError extends Error {},
  consumePublicBookingRequest: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/server/booking/availability", () => ({
  BookingServiceUnavailableError: class BookingServiceUnavailableError extends Error {},
  BookingUnavailableError: class BookingUnavailableError extends Error {},
}));

vi.mock("@/server/booking/service", () => ({
  AppointmentSlotUnavailableError: class AppointmentSlotUnavailableError extends Error {},
  BookingIdempotencyConflictError: class BookingIdempotencyConflictError extends Error {},
  submitPublicBooking: vi.fn(),
}));

async function getConfiguredHeaders() {
  if (!nextConfig.headers) throw new Error("Security headers are not configured.");
  return nextConfig.headers();
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("public appointment request body limit", () => {
  it("rejects a declared oversized body before parsing", async () => {
    const request = new Request("http://localhost/api/appointments", {
      method: "POST",
      headers: {
        "content-length": String(MAX_PUBLIC_BOOKING_BODY_BYTES + 1),
      },
      body: "not-json",
    });

    await expect(readPublicBookingJson(request)).resolves.toEqual({
      ok: false,
      reason: "too_large",
    });
  });

  it("enforces the limit while reading bodies without a trusted length", async () => {
    const request = new Request("http://localhost/api/appointments", {
      method: "POST",
      body: "x".repeat(MAX_PUBLIC_BOOKING_BODY_BYTES + 1),
    });

    await expect(readPublicBookingJson(request)).resolves.toEqual({
      ok: false,
      reason: "too_large",
    });
  });

  it("returns 413 from the submission endpoint without creating a booking", async () => {
    const response = await submitAppointment(
      new Request("http://localhost/api/appointments", {
        method: "POST",
        headers: {
          "content-length": String(MAX_PUBLIC_BOOKING_BODY_BYTES + 1),
          "idempotency-key": "a1b2c3d4-e5f6-4789-8123-456789abcdef",
        },
        body: "not-json",
      }),
    );

    expect(response.status).toBe(413);
    await expect(response.json()).resolves.toEqual({
      error: "request_too_large",
    });
    expect(submitPublicBooking).not.toHaveBeenCalled();
  });
});

describe("client IP extraction", () => {
  it("ignores spoofable forwarded-for values and accepts only a valid canonical proxy address", () => {
    expect(
      getClientIpAddress(
        new Headers({ "x-forwarded-for": "198.51.100.10" }),
      ),
    ).toBe("unknown");
    expect(
      getClientIpAddress(
        new Headers({
          "x-real-ip": "203.0.113.8",
          "x-forwarded-for": "198.51.100.10",
        }),
      ),
    ).toBe("203.0.113.8");
    expect(
      getClientIpAddress(
        new Headers({ "x-real-ip": "attacker, 127.0.0.1" }),
      ),
    ).toBe("unknown");
  });
});

describe("global security headers", () => {
  it("sets baseline headers and enables HSTS only with explicit production opt-in", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("ENABLE_HSTS", "false");
    const withoutHsts = await getConfiguredHeaders();
    const baselineHeaders = withoutHsts[0].headers;

    expect(baselineHeaders).toContainEqual({
      key: "X-Content-Type-Options",
      value: "nosniff",
    });
    expect(baselineHeaders).toContainEqual({
      key: "Referrer-Policy",
      value: "strict-origin-when-cross-origin",
    });
    expect(baselineHeaders).toContainEqual({
      key: "X-Frame-Options",
      value: "DENY",
    });
    expect(baselineHeaders).not.toContainEqual(
      expect.objectContaining({ key: "Strict-Transport-Security" }),
    );

    vi.stubEnv("ENABLE_HSTS", "true");
    const withHsts = await getConfiguredHeaders();
    expect(withHsts[0].headers).toContainEqual({
      key: "Strict-Transport-Security",
      value: "max-age=31536000",
    });

    vi.stubEnv("NODE_ENV", "development");
    const development = await getConfiguredHeaders();
    expect(development[0].headers).not.toContainEqual(
      expect.objectContaining({ key: "Strict-Transport-Security" }),
    );
  });
});
