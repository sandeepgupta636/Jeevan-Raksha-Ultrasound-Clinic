import {
  bookingIdempotencyKeySchema,
  publicBookingInputSchema,
} from "@/server/booking/schemas";
import {
  bookingErrorResponse,
  logBookingFailure,
  readPublicBookingJson,
} from "@/server/booking/http";
import { getClientIpAddress } from "@/server/http/client-ip";
import { consumePublicBookingRequest } from "@/server/booking/rate-limit";
import { submitPublicBooking } from "@/server/booking/service";

export async function POST(request: Request): Promise<Response> {
  const clientIpAddress = getClientIpAddress(request.headers);

  try {
    await consumePublicBookingRequest(
      "submission",
      clientIpAddress,
    );

    const idempotencyKey = bookingIdempotencyKeySchema.safeParse(
      request.headers.get("idempotency-key"),
    );
    if (!idempotencyKey.success) {
      return Response.json(
        { error: "invalid_request" },
        { status: 400, headers: { "Cache-Control": "no-store" } },
      );
    }

    const body = await readPublicBookingJson(request);
    if (!body.ok && body.reason === "too_large") {
      return Response.json(
        { error: "request_too_large" },
        { status: 413, headers: { "Cache-Control": "no-store" } },
      );
    }
    if (!body.ok) {
      return Response.json(
        { error: "invalid_request" },
        { status: 400, headers: { "Cache-Control": "no-store" } },
      );
    }

    const parsed = publicBookingInputSchema.safeParse(body.value);
    if (!parsed.success) {
      return Response.json(
        { error: "invalid_booking_details" },
        { status: 400, headers: { "Cache-Control": "no-store" } },
      );
    }

    const result = await submitPublicBooking(
      parsed.data,
      idempotencyKey.data,
    );
    const { appointment } = result;
    return Response.json(
      {
        referenceNumber: appointment.referenceNumber,
        startAt: appointment.startAt.toISOString(),
        endAt: appointment.endAt.toISOString(),
        durationMinutes: appointment.durationMinutes,
        status: appointment.status,
      },
      {
        status: result.replayed ? 200 : 201,
        headers: { "Cache-Control": "no-store" },
      },
    );
  } catch (error) {
    const response = bookingErrorResponse(error);
    if (response) return response;

    logBookingFailure("Public appointment submission failed.", error);
    return Response.json(
      { error: "booking_temporarily_unavailable" },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
