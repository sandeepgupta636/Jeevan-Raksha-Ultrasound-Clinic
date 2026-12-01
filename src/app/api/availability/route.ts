import {
  bookingAvailabilityQuerySchema,
} from "@/server/booking/schemas";
import {
  getAvailableBookingTimes,
} from "@/server/booking/availability";
import {
  bookingErrorResponse,
  logBookingFailure,
} from "@/server/booking/http";
import { getClientIpAddress } from "@/server/http/client-ip";
import { consumePublicBookingRequest } from "@/server/booking/rate-limit";

export async function GET(request: Request): Promise<Response> {
  const clientIpAddress = getClientIpAddress(request.headers);

  try {
    await consumePublicBookingRequest(
      "availability",
      clientIpAddress,
    );

    const searchParams = new URL(request.url).searchParams;
    const parsed = bookingAvailabilityQuerySchema.safeParse({
      calendarSystem: searchParams.get("calendarSystem"),
      date: searchParams.get("date"),
    });
    if (!parsed.success) {
      return Response.json(
        { error: "invalid_request" },
        { status: 400, headers: { "Cache-Control": "no-store" } },
      );
    }

    const availability = await getAvailableBookingTimes(parsed.data);
    return Response.json(availability, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    const response = bookingErrorResponse(error);
    if (response) return response;

    logBookingFailure("Public availability lookup failed.", error);
    return Response.json(
      { error: "availability_temporarily_unavailable" },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
