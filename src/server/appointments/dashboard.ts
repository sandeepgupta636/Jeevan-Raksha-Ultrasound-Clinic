import "server-only";
import { fromZonedTime, formatInTimeZone } from "date-fns-tz";
import { AppointmentStatus } from "@/generated/prisma/client";
import {
  CalendarDateError,
  toBikramSambatDate,
} from "@/lib/calendar/bs-ad";
import { CLINIC_TIME_ZONE } from "@/lib/timezone";
import { prisma } from "@/server/db/client";
import { adminCalendarQuerySchema } from "@/server/appointments/calendar-schemas";
import {
  addCalendarDays,
  getAdminCalendarDateRange,
  getClinicCalendarInstantRange,
} from "@/lib/calendar/date-range";

const activeAppointmentStatuses = [
  AppointmentStatus.PENDING,
  AppointmentStatus.CONFIRMED,
  AppointmentStatus.CHECKED_IN,
];

export async function getAdminDashboardData(now: Date = new Date()) {
  const todayAD = formatInTimeZone(now, CLINIC_TIME_ZONE, "yyyy-MM-dd");
  const tomorrowAD = addCalendarDays(todayAD, 1);
  const todayStart = fromZonedTime(
    `${todayAD}T00:00:00`,
    CLINIC_TIME_ZONE,
  );
  const tomorrowStart = fromZonedTime(
    `${tomorrowAD}T00:00:00`,
    CLINIC_TIME_ZONE,
  );

  const [statusGroups, todayCount, upcomingAppointments] = await Promise.all([
    prisma.appointment.groupBy({
      by: ["status"],
      _count: { _all: true },
    }),
    prisma.appointment.count({
      where: { startAt: { gte: todayStart, lt: tomorrowStart } },
    }),
    prisma.appointment.findMany({
      where: {
        status: { in: activeAppointmentStatuses },
        startAt: { gte: now },
      },
      orderBy: [{ startAt: "asc" }, { id: "asc" }],
      take: 8,
      select: {
        id: true,
        referenceNumber: true,
        startAt: true,
        endAt: true,
        status: true,
        patient: { select: { fullName: true } },
        service: { select: { name: true } },
      },
    }),
  ]);

  const counts = new Map(
    statusGroups.map(({ status, _count }) => [status, _count._all]),
  );
  const count = (status: AppointmentStatus) => counts.get(status) ?? 0;

  return {
    todayAD,
    todayCount,
    pendingCount: count(AppointmentStatus.PENDING),
    confirmedCount: count(AppointmentStatus.CONFIRMED),
    checkedInCount: count(AppointmentStatus.CHECKED_IN),
    completedCount: count(AppointmentStatus.COMPLETED),
    cancelledOrRejectedCount:
      count(AppointmentStatus.CANCELLED) + count(AppointmentStatus.REJECTED),
    noShowCount: count(AppointmentStatus.NO_SHOW),
    upcomingAppointments,
  };
}

export async function getAdminCalendarData(rawInput: unknown) {
  const input = adminCalendarQuerySchema.parse(rawInput);
  const { rangeStart, rangeEnd } = getAdminCalendarDateRange(input);
  const { rangeStartAt, rangeEndAt } = getClinicCalendarInstantRange({
    rangeStart,
    rangeEnd,
  });
  const selectedDateRange = getClinicCalendarInstantRange({
    rangeStart: input.date,
    rangeEnd: addCalendarDays(input.date, 1),
  });

  const [calendarAppointments, selectedAppointments] = await Promise.all([
    prisma.appointment.findMany({
      where: { startAt: { gte: rangeStartAt, lt: rangeEndAt } },
      orderBy: [{ startAt: "asc" }, { id: "asc" }],
      select: { startAt: true, status: true },
    }),
    prisma.appointment.findMany({
      where: {
        startAt: {
          gte: selectedDateRange.rangeStartAt,
          lt: selectedDateRange.rangeEndAt,
        },
      },
      orderBy: [{ startAt: "asc" }, { id: "asc" }],
      select: {
        id: true,
        referenceNumber: true,
        startAt: true,
        endAt: true,
        durationMinutes: true,
        status: true,
        patient: { select: { fullName: true } },
        service: { select: { name: true } },
      },
    }),
  ]);

  return {
    date: input.date,
    view: input.view,
    rangeStart,
    rangeEnd,
    selectedDateBS: tryGetBikramSambatDate(input.date),
    calendarAppointments,
    selectedAppointments,
  };
}

function tryGetBikramSambatDate(date: string): string | null {
  try {
    return toBikramSambatDate(date);
  } catch (error) {
    if (error instanceof CalendarDateError) return null;
    throw error;
  }
}

export type AdminCalendarData = Awaited<
  ReturnType<typeof getAdminCalendarData>
>;
