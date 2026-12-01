import { fromZonedTime } from "date-fns-tz";
import type { AdminCalendarQuery } from "@/server/appointments/calendar-schemas";
import { CLINIC_TIME_ZONE } from "@/lib/timezone";

export function getAdminCalendarDateRange(
  input: AdminCalendarQuery,
): { rangeStart: string; rangeEnd: string } {
  const selectedDate = dateOnlyToUtc(input.date);
  if (input.view === "day") {
    return {
      rangeStart: input.date,
      rangeEnd: addCalendarDays(input.date, 1),
    };
  }

  if (input.view === "week") {
    const weekStart = addCalendarDays(input.date, -selectedDate.getUTCDay());
    return { rangeStart: weekStart, rangeEnd: addCalendarDays(weekStart, 7) };
  }

  const firstOfMonth = `${input.date.slice(0, 7)}-01`;
  const monthStart = addCalendarDays(
    firstOfMonth,
    -dateOnlyToUtc(firstOfMonth).getUTCDay(),
  );
  return { rangeStart: monthStart, rangeEnd: addCalendarDays(monthStart, 42) };
}

export function getClinicCalendarInstantRange(range: {
  rangeStart: string;
  rangeEnd: string;
}): { rangeStartAt: Date; rangeEndAt: Date } {
  return {
    rangeStartAt: fromZonedTime(
      `${range.rangeStart}T00:00:00`,
      CLINIC_TIME_ZONE,
    ),
    rangeEndAt: fromZonedTime(`${range.rangeEnd}T00:00:00`, CLINIC_TIME_ZONE),
  };
}

function dateOnlyToUtc(value: string): Date {
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(0);
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCFullYear(year, month - 1, day);
  return date;
}

export function addCalendarDays(value: string, days: number): string {
  const date = dateOnlyToUtc(value);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
