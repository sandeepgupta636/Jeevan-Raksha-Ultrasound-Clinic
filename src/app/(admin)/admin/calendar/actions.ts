"use server";

import { adminCalendarQuerySchema } from "@/server/appointments/calendar-schemas";
import {
  getAdminCalendarData,
  type AdminCalendarData,
} from "@/server/appointments/dashboard";
import { requireCurrentAdminSession } from "@/server/auth/session";

export interface CalendarLoadResult {
  data?: AdminCalendarData;
  error?: string;
}


export async function loadAdminCalendarAction(
  date: string,
  view: string,
): Promise<CalendarLoadResult> {
  await requireCurrentAdminSession();
  const parsed = adminCalendarQuerySchema.safeParse({ date, view });
  if (!parsed.success) {
    return {
      error:
        parsed.error.issues[0]?.message ??
        "Choose a valid date and calendar view.",
    };
  }

  return { data: await getAdminCalendarData(parsed.data) };
}
