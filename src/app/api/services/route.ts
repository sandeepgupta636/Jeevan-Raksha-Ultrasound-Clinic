import {
  bookingErrorResponse,
  logBookingFailure,
} from "@/server/booking/http";
import { getClientIpAddress } from "@/server/http/client-ip";
import { listPublicBookingServices } from "@/server/booking/availability";
import { consumePublicBookingRequest } from "@/server/booking/rate-limit";

export async function GET(request: Request): Promise<Response> {
  const clientIpAddress = getClientIpAddress(request.headers);

  try {
    await consumePublicBookingRequest(
      "services",
      clientIpAddress,
    );
    const services = await listPublicBookingServices();
    return Response.json(
      { services },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    const response = bookingErrorResponse(error);
    if (response) return response;

    logBookingFailure("Public service listing failed.", error);
    return Response.json(
      { error: "service_temporarily_unavailable" },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
