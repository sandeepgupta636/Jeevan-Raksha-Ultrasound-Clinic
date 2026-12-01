"use server";

import { requireCurrentAdminSession } from "@/server/auth/session";
import { CalendarDateError } from "@/lib/calendar/bs-ad";
import { adminCalendarQuerySchema } from "@/server/appointments/calendar-schemas";
import { getAdminAvailabilityPreview } from "@/server/booking/availability";

export async function loadAdminAvailabilityAction(date: string) {
  await requireCurrentAdminSession();
  const parsed = adminCalendarQuerySchema.safeParse({ date, view: "day" });
  if (!parsed.success) return { error: "Choose a valid Gregorian date." };
  try {
    return { data: await getAdminAvailabilityPreview(parsed.data.date) };
  } catch (error) {
    if (error instanceof CalendarDateError) {
      return { error: "The selected date is outside the supported BS calendar range." };
    }
    throw error;
  }
}
