import "server-only";
import { createHmac } from "node:crypto";
import { AppointmentStatus } from "@/generated/prisma/client";
import { getAuthSecret } from "@/lib/env";
import {
  CalendarDateError,
  toGregorianDate,
} from "@/lib/calendar/bs-ad";
import { fromZonedTime } from "date-fns-tz";
import { CLINIC_TIME_ZONE } from "@/lib/timezone";
import { prisma } from "@/server/db/client";
import { createPendingAppointmentInTransaction } from "@/server/appointments/repository";
import {
  getAvailableBookingTimes,
  BookingUnavailableError,
} from "@/server/booking/availability";
import { lockBookingConfiguration } from "@/server/booking/config-lock";
import {
  bookingIdempotencyKeySchema,
  publicBookingInputSchema,
  type PublicBookingInput,
} from "@/server/booking/schemas";

export class AppointmentSlotUnavailableError extends Error {
  constructor() {
    super("The selected time is no longer available.");
    this.name = "AppointmentSlotUnavailableError";
  }
}

export class BookingIdempotencyConflictError extends Error {
  constructor() {
    super("The booking request could not be completed.");
    this.name = "BookingIdempotencyConflictError";
  }
}

function createReferenceNumber(idempotencyKey: string): string {
  const digest = createHmac("sha256", getAuthSecret())
    .update(`public-booking-reference:${idempotencyKey}`)
    .digest("base64url")
    .slice(0, 24)
    .toUpperCase();
  return `JR-${digest}`;
}

function hasAppointmentOverlapConflict(error: unknown): boolean {
  const pending: unknown[] = [error];
  const seen = new Set<object>();

  while (pending.length > 0) {
    const current = pending.pop();
    if (typeof current !== "object" || current === null || seen.has(current)) {
      continue;
    }
    seen.add(current);

    const record = current as Record<string, unknown>;
    if (record.code === "23P01") return true;
    if (
      typeof record.message === "string" &&
      record.message.includes("23P01") &&
      record.message.includes("Appointment_no_blocking_overlap")
    ) {
      return true;
    }
    for (const key of ["cause", "originalError", "driverAdapterError"]) {
      if (record[key]) pending.push(record[key]);
    }
  }

  return false;
}

function existingBookingMatches(
  existing: {
    startAt: Date;
    patientNote: string | null;
    patient: {
      fullName: string;
      phone: string;
      address: string | null;
    };
  },
  input: PublicBookingInput,
  startAt: Date,
): boolean {
  return (
    existing.startAt.getTime() === startAt.getTime() &&
    existing.patient.fullName === input.patient.fullName &&
    existing.patient.phone === input.patient.phone &&
    existing.patient.address === input.patient.address &&
    existing.patientNote === input.scanReason
  );
}

export async function submitPublicBooking(
  rawInput: unknown,
  rawIdempotencyKey: unknown,
  now: Date = new Date(),
): Promise<{
  appointment: {
    referenceNumber: string;
    startAt: Date;
    endAt: Date;
    durationMinutes: number;
    status: AppointmentStatus;
  };
  replayed: boolean;
}> {
  const input = publicBookingInputSchema.parse(rawInput);
  const idempotencyKey = bookingIdempotencyKeySchema.parse(rawIdempotencyKey);
  let dateAD: string;
  try {
    dateAD = toGregorianDate(input.date, input.calendarSystem);
  } catch (error) {
    if (error instanceof CalendarDateError) throw error;
    throw new CalendarDateError();
  }

  const startAt = fromZonedTime(
    `${dateAD}T${input.time}:00`,
    CLINIC_TIME_ZONE,
  );
  const referenceNumber = createReferenceNumber(idempotencyKey);

  try {
    return await prisma.$transaction(async (transaction) => {
      await lockBookingConfiguration(transaction);
      await transaction.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${referenceNumber}, 0)) IS NULL AS locked`;
      const existing = await transaction.appointment.findUnique({
        where: { referenceNumber },
        select: {
          referenceNumber: true,
          startAt: true,
          endAt: true,
          durationMinutes: true,
          status: true,
          patientNote: true,
          patient: { select: { fullName: true, phone: true, address: true } },
        },
      });
      if (existing) {
        if (!existingBookingMatches(existing, input, startAt)) {
          throw new BookingIdempotencyConflictError();
        }
        return { appointment: existing, replayed: true };
      }

      const availability = await getAvailableBookingTimes(
        {
          calendarSystem: input.calendarSystem,
          date: input.date,
        },
        transaction,
        now,
      );
      const selectedSlot = availability.slots.find(
        (slot) => slot.startAt === startAt.toISOString(),
      );
      if (!selectedSlot) throw new AppointmentSlotUnavailableError();

      const appointment = await createPendingAppointmentInTransaction(
        transaction,
        {
          patient: input.patient,
          patientNote: input.scanReason,
          startAt,
        },
        referenceNumber,
      );
      return { appointment, replayed: false };
    });
  } catch (error) {
    if (error instanceof AppointmentSlotUnavailableError) throw error;
    if (error instanceof BookingIdempotencyConflictError) throw error;
    if (error instanceof BookingUnavailableError) throw error;
    if (error instanceof CalendarDateError) throw error;
    if (hasAppointmentOverlapConflict(error)) {
      throw new AppointmentSlotUnavailableError();
    }
    throw error;
  }
}

export async function findPublicBooking(referenceNumber: string) {
  return prisma.appointment.findUnique({
    where: { referenceNumber },
    select: {
      referenceNumber: true,
      startAt: true,
      durationMinutes: true,
      status: true,
      service: { select: { name: true } },
    },
  });
}

export function isPendingBooking(
  status: AppointmentStatus,
): boolean {
  return status === AppointmentStatus.PENDING;
}

export type { PublicBookingInput };
