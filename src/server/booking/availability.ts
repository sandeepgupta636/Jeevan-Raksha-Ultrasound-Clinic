import "server-only";
import { AppointmentStatus, type Prisma, type PrismaClient } from "@/generated/prisma/client";
import { formatInTimeZone, fromZonedTime } from "date-fns-tz";
import {
  type CalendarSystem,
  toBikramSambatDate,
  toGregorianDate,
  CalendarDateError,
} from "@/lib/calendar/bs-ad";
import { CLINIC_TIME_ZONE } from "@/lib/timezone";
import { prisma } from "@/server/db/client";

type BookingDbClient = PrismaClient | Prisma.TransactionClient;

export interface TimeInterval {
  startAt: Date;
  endAt: Date;
}

export interface AvailableSlot {
  startAt: string;
  endAt: string;
  localTime: string;
}

export interface PreviewSlot extends AvailableSlot {
  state: "available" | "reserved" | "blocked";
}

export class BookingUnavailableError extends Error {
  constructor() {
    super("Public booking is not currently available.");
    this.name = "BookingUnavailableError";
  }
}

export async function listPublicBookingServices(client: BookingDbClient = prisma) {
  const settings = await client.clinicSettings.findUnique({ where: { id: "clinic" }, select: { bookingEnabled: true } });
  if (!settings?.bookingEnabled) throw new BookingUnavailableError();
  return client.service.findMany({
    where: { isActive: true },
    orderBy: [{ displayOrder: "asc" }, { name: "asc" }],
    select: { id: true, name: true, description: true },
  });
}

function formatLocalTime(time: Date): string {
  return `${String(time.getUTCHours()).padStart(2, "0")}:${String(time.getUTCMinutes()).padStart(2, "0")}`;
}

function nextGregorianDate(date: string): string {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + 1)).toISOString().slice(0, 10);
}

export function localDateTimeToInstant(date: string, time: string): Date {
  return fromZonedTime(`${date}T${time}:00`, CLINIC_TIME_ZONE);
}

export function calculateAvailableSlots(input: {
  date: string;
  openingTime: string;
  closingTime: string;
  durationMinutes: number;
  now: Date;
  minimumAdvanceMinutes: number | null;
  maximumAdvanceDays: number | null;
  blockedPeriods: TimeInterval[];
  appointments: TimeInterval[];
}): AvailableSlot[] {
  return calculateSlotPreview(input)
    .filter((slot) => slot.state === "available")
    .map(({ startAt, endAt, localTime }) => ({ startAt, endAt, localTime }));
}

export function calculateSlotPreview(input: {
  date: string;
  openingTime: string;
  closingTime: string;
  durationMinutes: number;
  now: Date;
  minimumAdvanceMinutes: number | null;
  maximumAdvanceDays: number | null;
  blockedPeriods: TimeInterval[];
  appointments: TimeInterval[];
}): PreviewSlot[] {
  const openingAt = localDateTimeToInstant(input.date, input.openingTime);
  const closingAt = localDateTimeToInstant(input.date, input.closingTime);
  if (
    !Number.isInteger(input.durationMinutes) ||
    input.durationMinutes < 1 ||
    openingAt >= closingAt
  ) {
    return [];
  }

  const durationMilliseconds = input.durationMinutes * 60_000;
  const minimumStart =
    input.minimumAdvanceMinutes === null
      ? input.now
      : new Date(
          input.now.getTime() + input.minimumAdvanceMinutes * 60_000,
        );
  const maximumStart =
    input.maximumAdvanceDays === null
      ? Number.POSITIVE_INFINITY
      : input.now.getTime() + input.maximumAdvanceDays * 86_400_000;
  const slots: PreviewSlot[] = [];

  for (
    let startMilliseconds = openingAt.getTime();
    startMilliseconds + durationMilliseconds <= closingAt.getTime();
    startMilliseconds += durationMilliseconds
  ) {
    const startAt = new Date(startMilliseconds);
    const endAt = new Date(startMilliseconds + durationMilliseconds);
    if (startAt < minimumStart || startAt.getTime() > maximumStart) continue;

    const blocked = input.blockedPeriods.some(
      (period) => startAt < period.endAt && endAt > period.startAt,
    );
    const reserved = input.appointments.some(
      (appointment) => startAt < appointment.endAt && endAt > appointment.startAt,
    );

    slots.push({
      startAt: startAt.toISOString(),
      endAt: endAt.toISOString(),
      localTime: formatInTimeZone(startAt, CLINIC_TIME_ZONE, "HH:mm"),
      state: blocked ? "blocked" : reserved ? "reserved" : "available",
    });
  }

  return slots;
}

export async function getAvailableBookingTimes(
  input: {
    calendarSystem: CalendarSystem;
    date: string;
  },
  client: BookingDbClient = prisma,
  now: Date = new Date(),
): Promise<{
  date: string;
  dateAD: string;
  dateBS: string;
  calendarSystem: CalendarSystem;
  durationMinutes: number;
  timezone: string;
  slots: AvailableSlot[];
}> {
  const preview = await loadAvailabilityPreview(input, client, now);
  if (!preview.bookingEnabled) throw new BookingUnavailableError();
  return {
    date: input.date,
    dateAD: preview.dateAD,
    dateBS: preview.dateBS,
    calendarSystem: input.calendarSystem,
    durationMinutes: preview.durationMinutes,
    timezone: preview.timezone,
    slots: preview.slots
      .filter((slot) => slot.state === "available")
      .map(({ startAt, endAt, localTime }) => ({ startAt, endAt, localTime })),
  };
}

export async function getAdminAvailabilityPreview(
  dateAD: string,
  now: Date = new Date(),
) {
  const preview = await loadAvailabilityPreview(
    { calendarSystem: "AD", date: dateAD },
    prisma,
    now,
    { adminPreview: true },
  );
  return {
    ...preview,
    slots: preview.slots,
    openingTime: preview.openingTime,
    closingTime: preview.closingTime,
    blockedPeriods: preview.blockedPeriods,
  };
}

async function loadAvailabilityPreview(
  input: { calendarSystem: CalendarSystem; date: string },
  client: BookingDbClient,
  now: Date,
  options: { adminPreview?: boolean } = {},
) {
  let dateAD: string;
  let dateBS: string;
  try {
    dateAD = toGregorianDate(input.date, input.calendarSystem);
    dateBS = toBikramSambatDate(dateAD);
  } catch (error) {
    if (error instanceof CalendarDateError) throw error;
    throw new CalendarDateError();
  }

  const todayKathmandu = formatInTimeZone(now, CLINIC_TIME_ZONE, "yyyy-MM-dd");
  const tomorrow = nextGregorianDate(todayKathmandu);
  const dayAfterTomorrow = nextGregorianDate(tomorrow);
  const withinPublicBookingWindow = dateAD === tomorrow || dateAD === dayAfterTomorrow;
  if (!options.adminPreview && !withinPublicBookingWindow) {
    throw new CalendarDateError();
  }

  const settings = await client.clinicSettings.findUnique({ where: { id: "clinic" } });
  if (!settings) throw new BookingUnavailableError();
  if (!settings.bookingEnabled && !options.adminPreview) {
    throw new BookingUnavailableError();
  }

  const [year, month, day] = dateAD.split("-").map(Number);
  const dayOfWeek = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  const [workingHours, appointments, blockedPeriods] = await Promise.all([
    client.workingHours.findUnique({ where: { dayOfWeek } }),
    client.appointment.findMany({
      where: {
        status: {
          in: [
            AppointmentStatus.PENDING,
            AppointmentStatus.CONFIRMED,
            AppointmentStatus.CHECKED_IN,
          ],
        },
        startAt: {
          lt: localDateTimeToInstant(nextGregorianDate(dateAD), "00:00"),
        },
        endAt: {
          gt: localDateTimeToInstant(dateAD, "00:00"),
        },
      },
      select: { startAt: true, endAt: true },
    }),
    client.blockedPeriod.findMany({
      where: {
        startDateTime: {
          lt: localDateTimeToInstant(nextGregorianDate(dateAD), "00:00"),
        },
        endDateTime: { gt: localDateTimeToInstant(dateAD, "00:00") },
      },
      select: { startDateTime: true, endDateTime: true },
    }),
  ]);
  const durationMinutes = settings.defaultAppointmentDurationMinutes;

  const openingTime = workingHours?.openingTime
    ? formatLocalTime(workingHours.openingTime)
    : null;
  const closingTime = workingHours?.closingTime
    ? formatLocalTime(workingHours.closingTime)
    : null;
  let slots: PreviewSlot[] = [];
  if (workingHours?.isOpen && openingTime && closingTime && withinPublicBookingWindow) {
    slots = calculateSlotPreview({
      date: dateAD,
      openingTime,
      closingTime,
      durationMinutes,
      now,
      minimumAdvanceMinutes: settings.minimumAdvanceMinutes,
      maximumAdvanceDays: settings.maximumAdvanceDays,
      blockedPeriods: blockedPeriods.map(({ startDateTime, endDateTime }) => ({
        startAt: startDateTime,
        endAt: endDateTime,
      })),
      appointments,
    });
  }

  return {
    date: dateAD,
    dateAD,
    dateBS,
    durationMinutes,
    timezone: settings.timezone,
    bookingEnabled: settings.bookingEnabled,
    withinPublicBookingWindow,
    isOpen: Boolean(workingHours?.isOpen && openingTime && closingTime),
    openingTime,
    closingTime,
    blockedPeriods: blockedPeriods.map(({ startDateTime, endDateTime }) => ({
      startAt: startDateTime.toISOString(),
      endAt: endDateTime.toISOString(),
    })),
    slots,
  };
}
