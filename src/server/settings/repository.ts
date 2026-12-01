import "server-only";
import { formatInTimeZone } from "date-fns-tz";
import {
  AppointmentStatus,
  type Prisma,
} from "@/generated/prisma/client";
import { CLINIC_TIME_ZONE } from "@/lib/timezone";
import { lockBookingConfiguration } from "@/server/booking/config-lock";
import { prisma } from "@/server/db/client";
import type {
  blockedPeriodInputSchema,
  clinicSettingsInputSchema,
  serviceInputSchema,
  workingHoursWeekSchema,
} from "@/server/settings/schemas";
import type { z } from "zod";

type SettingsTransaction = Prisma.TransactionClient;
type ClinicSettingsInput = z.infer<typeof clinicSettingsInputSchema>;
type ServiceInput = z.infer<typeof serviceInputSchema>;
type BlockedPeriodInput = z.infer<typeof blockedPeriodInputSchema>;
type WorkingHoursWeekInput = z.infer<typeof workingHoursWeekSchema>;

const reservingStatuses = [
  AppointmentStatus.PENDING,
  AppointmentStatus.CONFIRMED,
  AppointmentStatus.CHECKED_IN,
];

export class SettingsConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SettingsConflictError";
  }
}

export async function getClinicSettingsData() {
  const [settings, services, storedHours, blockedPeriods] = await Promise.all([
    prisma.clinicSettings.findUnique({ where: { id: "clinic" } }),
    prisma.service.findMany({
      orderBy: [{ displayOrder: "asc" }, { name: "asc" }],
      select: {
        id: true,
        name: true,
        description: true,
        durationMinutes: true,
        isActive: true,
        displayOrder: true,
      },
    }),
    prisma.workingHours.findMany({ orderBy: { dayOfWeek: "asc" } }),
    prisma.blockedPeriod.findMany({
      where: { endDateTime: { gte: new Date() } },
      orderBy: { startDateTime: "asc" },
      take: 100,
      select: { id: true, startDateTime: true, endDateTime: true, reason: true },
    }),
  ]);

  const workingHours = Array.from({ length: 7 }, (_, dayOfWeek) => {
    const stored = storedHours.find((hours) => hours.dayOfWeek === dayOfWeek);
    return {
      dayOfWeek,
      isOpen: stored?.isOpen ?? false,
      openingTime: stored?.openingTime
        ? formatTime(stored.openingTime)
        : "",
      closingTime: stored?.closingTime
        ? formatTime(stored.closingTime)
        : "",
    };
  });

  return { settings, services, workingHours, blockedPeriods };
}

export async function saveClinicSettings(
  input: ClinicSettingsInput,
  adminUserId: string,
) {
  return prisma.$transaction(async (transaction) => {
    await lockBookingConfiguration(transaction);
    if (input.bookingEnabled) {
      const openDayCount = await transaction.workingHours.count({
          where: {
            isOpen: true,
            openingTime: { not: null },
            closingTime: { not: null },
          },
        });
      if (openDayCount === 0) {
        throw new SettingsConflictError(
          "Configure at least one open day before enabling public bookings.",
        );
      }
    }

    const existing = await transaction.clinicSettings.findUnique({
      where: { id: "clinic" },
    });
    const data = {
      timezone: input.timezone,
      defaultAppointmentDurationMinutes:
        input.defaultAppointmentDurationMinutes,
      minimumAdvanceMinutes: input.minimumAdvanceMinutes ?? null,
      maximumAdvanceDays: input.maximumAdvanceDays ?? null,
      calendarDisplayPreference: input.calendarDisplayPreference,
      bookingEnabled: input.bookingEnabled,
      updatedById: adminUserId,
    };
    const saved = existing
      ? await transaction.clinicSettings.update({
          where: { id: "clinic" },
          data,
        })
      : await transaction.clinicSettings.create({
          data: { id: "clinic", ...data },
        });

    const changedFields = existing
      ? Object.keys(data).filter(
          (field) =>
            field !== "updatedById" &&
            existing[field as keyof typeof existing] !==
              data[field as keyof typeof data],
        )
      : Object.keys(data).filter((field) => field !== "updatedById");
    if (changedFields.length > 0) {
      await transaction.auditLog.create({
        data: {
          userId: adminUserId,
          action: existing ? "CLINIC_SETTINGS_UPDATED" : "CLINIC_SETTINGS_CREATED",
          entityType: "ClinicSettings",
          entityId: "clinic",
          details: { changedFields },
        },
      });
    }
    return saved;
  });
}

export async function saveService(
  input: ServiceInput,
  serviceId: string | undefined,
  adminUserId: string,
) {
  return prisma.$transaction(async (transaction) => {
    await lockBookingConfiguration(transaction);
    const existing = serviceId
      ? await transaction.service.findUnique({ where: { id: serviceId } })
      : null;
    if (serviceId && !existing) {
      throw new SettingsConflictError("That service no longer exists. Refresh and try again.");
    }

    const saved = existing
      ? await transaction.service.update({
          where: { id: existing.id },
          data: input,
        })
      : await transaction.service.create({ data: input });
    const changedFields = existing
      ? Object.keys(input).filter(
          (field) =>
            existing[field as keyof typeof existing] !==
            input[field as keyof typeof input],
        )
      : Object.keys(input);

    if (changedFields.length > 0) {
      await transaction.auditLog.create({
        data: {
          userId: adminUserId,
          action: existing ? "SERVICE_UPDATED" : "SERVICE_CREATED",
          entityType: "Service",
          entityId: saved.id,
          details: { changedFields },
        },
      });
    }
    return saved;
  });
}

export async function saveWorkingHoursWeek(
  days: WorkingHoursWeekInput,
  adminUserId: string,
) {
  return prisma.$transaction(async (transaction) => {
    await lockBookingConfiguration(transaction);
    await ensureExistingAppointmentsFitSchedule(transaction, days);

    const changedDays: number[] = [];
    for (const day of days) {
      const values = day.isOpen
        ? {
            dayOfWeek: day.dayOfWeek,
            isOpen: true,
            openingTime: timeAsDate(day.openingTime),
            closingTime: timeAsDate(day.closingTime),
          }
        : { dayOfWeek: day.dayOfWeek, isOpen: false, openingTime: null, closingTime: null };
      const existing = await transaction.workingHours.findUnique({
        where: { dayOfWeek: day.dayOfWeek },
      });
      if (
        existing &&
        existing.isOpen === values.isOpen &&
        formatTime(existing.openingTime) ===
          (day.isOpen ? day.openingTime : "") &&
        formatTime(existing.closingTime) ===
          (day.isOpen ? day.closingTime : "")
      ) {
        continue;
      }
      await transaction.workingHours.upsert({
        where: { dayOfWeek: day.dayOfWeek },
        create: values,
        update: values,
      });
      changedDays.push(day.dayOfWeek);
    }

    if (changedDays.length > 0) {
      await transaction.auditLog.create({
        data: {
          userId: adminUserId,
          action: "WORKING_HOURS_UPDATED",
          entityType: "WorkingHours",
          entityId: "weekly",
          details: { changedDays },
        },
      });
    }
    return { changedDays };
  });
}

export async function createBlockedPeriod(
  input: BlockedPeriodInput,
  startDateTime: Date,
  endDateTime: Date,
  adminUserId: string,
) {
  return prisma.$transaction(async (transaction) => {
    await lockBookingConfiguration(transaction);
    const overlappingAppointment = await transaction.appointment.findFirst({
      where: {
        status: { in: reservingStatuses },
        startAt: { lt: endDateTime },
        endAt: { gt: startDateTime },
      },
      select: { id: true },
    });
    if (overlappingAppointment) {
      throw new SettingsConflictError(
        "This blocked period overlaps a reserved appointment. Adjust the period without changing the existing booking.",
      );
    }

    const blockedPeriod = await transaction.blockedPeriod.create({
      data: {
        startDateTime,
        endDateTime,
        reason: input.reason,
      },
    });
    await transaction.auditLog.create({
      data: {
        userId: adminUserId,
        action: "BLOCKED_PERIOD_CREATED",
        entityType: "BlockedPeriod",
        entityId: blockedPeriod.id,
        details: {
          startDateTime: startDateTime.toISOString(),
          endDateTime: endDateTime.toISOString(),
        },
      },
    });
    return blockedPeriod;
  });
}

export async function deleteBlockedPeriod(
  blockedPeriodId: string,
  adminUserId: string,
) {
  return prisma.$transaction(async (transaction) => {
    await lockBookingConfiguration(transaction);
    const period = await transaction.blockedPeriod.findUnique({
      where: { id: blockedPeriodId },
      select: { id: true, startDateTime: true, endDateTime: true },
    });
    if (!period) {
      throw new SettingsConflictError("That blocked period no longer exists. Refresh and try again.");
    }
    await transaction.blockedPeriod.delete({ where: { id: period.id } });
    await transaction.auditLog.create({
      data: {
        userId: adminUserId,
        action: "BLOCKED_PERIOD_DELETED",
        entityType: "BlockedPeriod",
        entityId: period.id,
        details: {
          startDateTime: period.startDateTime.toISOString(),
          endDateTime: period.endDateTime.toISOString(),
        },
      },
    });
    return { id: period.id };
  });
}

async function ensureExistingAppointmentsFitSchedule(
  transaction: SettingsTransaction,
  days: WorkingHoursWeekInput,
): Promise<void> {
  const appointments = await transaction.appointment.findMany({
    where: {
      status: { in: reservingStatuses },
      endAt: { gt: new Date() },
    },
    select: { startAt: true, endAt: true },
  });
  const hoursByDay = new Map(days.map((day) => [day.dayOfWeek, day]));

  for (const appointment of appointments) {
    const localStartDate = formatInTimeZone(
      appointment.startAt,
      CLINIC_TIME_ZONE,
      "yyyy-MM-dd",
    );
    const localEndDate = formatInTimeZone(
      appointment.endAt,
      CLINIC_TIME_ZONE,
      "yyyy-MM-dd",
    );
    const [year, month, dayOfMonth] = localStartDate.split("-").map(Number);
    const dayOfWeek = new Date(
      Date.UTC(year, month - 1, dayOfMonth),
    ).getUTCDay();
    const schedule = hoursByDay.get(dayOfWeek);
    const startTime = formatInTimeZone(
      appointment.startAt,
      CLINIC_TIME_ZONE,
      "HH:mm",
    );
    const endTime = formatInTimeZone(
      appointment.endAt,
      CLINIC_TIME_ZONE,
      "HH:mm",
    );
    if (
      !schedule?.isOpen ||
      localStartDate !== localEndDate ||
      startTime < schedule.openingTime ||
      endTime > schedule.closingTime
    ) {
      throw new SettingsConflictError(
        "These working hours would fall outside an existing reserved appointment. Adjust the schedule without changing existing bookings.",
      );
    }
  }
}

function timeAsDate(time: string): Date {
  return new Date(`1970-01-01T${time}:00.000Z`);
}

function formatTime(time: Date | null): string {
  if (!time) return "";
  return `${String(time.getUTCHours()).padStart(2, "0")}:${String(
    time.getUTCMinutes(),
  ).padStart(2, "0")}`;
}
