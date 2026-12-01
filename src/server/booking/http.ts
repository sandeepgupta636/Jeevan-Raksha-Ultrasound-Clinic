import { CalendarDateError } from "@/lib/calendar/bs-ad";
import { BookingUnavailableError } from "@/server/booking/availability";
import {
  AppointmentSlotUnavailableError,
  BookingIdempotencyConflictError,
} from "@/server/booking/service";
import { PublicBookingRateLimitError } from "@/server/booking/rate-limit";

export const MAX_PUBLIC_BOOKING_BODY_BYTES = 16 * 1024;

export type PublicBookingJsonResult =
  | { ok: true; value: unknown }
  | { ok: false; reason: "too_large" | "invalid_json" };

export async function readPublicBookingJson(
  request: Request,
): Promise<PublicBookingJsonResult> {
  const contentLength = request.headers.get("content-length");
  if (
    contentLength &&
    /^\d+$/.test(contentLength) &&
    Number(contentLength) > MAX_PUBLIC_BOOKING_BODY_BYTES
  ) {
    return { ok: false, reason: "too_large" };
  }

  if (!request.body) return { ok: false, reason: "invalid_json" };

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      totalBytes += value.byteLength;
      if (totalBytes > MAX_PUBLIC_BOOKING_BODY_BYTES) {
        try {
          await reader.cancel();
        } catch {
          // The body is oversized regardless of whether cancellation succeeds.
        }
        return { ok: false, reason: "too_large" };
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const bytes = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  try {
    return {
      ok: true,
      value: JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)),
    };
  } catch {
    return { ok: false, reason: "invalid_json" };
  }
}

export function bookingErrorResponse(error: unknown): Response | null {
  const headers = { "Cache-Control": "no-store" };

  if (error instanceof PublicBookingRateLimitError) {
    return Response.json(
      { error: "rate_limited" },
      { status: 429, headers: { ...headers, "Retry-After": "900" } },
    );
  }
  if (error instanceof BookingUnavailableError) {
    return Response.json(
      { error: "booking_unavailable" },
      { status: 503, headers },
    );
  }
  if (error instanceof CalendarDateError) {
    return Response.json({ error: "invalid_date" }, { status: 400, headers });
  }
  if (
    error instanceof AppointmentSlotUnavailableError ||
    error instanceof BookingIdempotencyConflictError
  ) {
    return Response.json(
      { error: "slot_unavailable" },
      { status: 409, headers },
    );
  }

  return null;
}

export function logBookingFailure(label: string, error: unknown): void {
  console.error(label, {
    errorName:
      error instanceof Error ? error.name : "UnknownPublicBookingError",
  });
}
