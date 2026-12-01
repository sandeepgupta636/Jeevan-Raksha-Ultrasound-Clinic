import "server-only";
import { randomBytes } from "node:crypto";
import { fromZonedTime } from "date-fns-tz";
import { AppointmentStatus, type Prisma } from "@/generated/prisma/client";
import { CLINIC_TIME_ZONE } from "@/lib/timezone";
import { prisma } from "@/server/db/client";
import {
  appointmentListInputSchema,
  pendingAppointmentInputSchema,
  type AppointmentListInput,
  type PendingAppointmentInput,
} from "@/server/appointments/schemas";

function createReferenceNumber(): string {
  return `JR-${randomBytes(10).toString("base64url").toUpperCase()}`;
}

export async function createPendingAppointment(input: unknown) {
  const appointment = pendingAppointmentInputSchema.parse(input);

  return prisma.$transaction((transaction) =>
    createPendingAppointmentInTransaction(
      transaction,
      appointment,
      createReferenceNumber(),
    ),
  );
}

export async function createPendingAppointmentInTransaction(
  transaction: Prisma.TransactionClient,
  appointment: PendingAppointmentInput,
  referenceNumber: string,
) {
  const settings = await transaction.clinicSettings.findUnique({
    where: { id: "clinic" },
    select: { defaultAppointmentDurationMinutes: true },
  });

  if (!settings) {
    throw new Error(
      "Clinic settings are missing; initialize the database before creating appointments.",
    );
  }

  const durationMinutes = settings.defaultAppointmentDurationMinutes;
  const endAt = new Date(
    appointment.startAt.getTime() + durationMinutes * 60_000,
  );

  return transaction.appointment.create({
    data: {
      referenceNumber,
      startAt: appointment.startAt,
      endAt,
      durationMinutes,
      status: AppointmentStatus.PENDING,
      patientNote: appointment.patientNote,
      service: appointment.serviceId
        ? { connect: { id: appointment.serviceId } }
        : undefined,
      patient: { create: appointment.patient },
    },
    select: {
      id: true,
      referenceNumber: true,
      startAt: true,
      endAt: true,
      durationMinutes: true,
      status: true,
    },
  });
}

export class AppointmentServiceUnavailableError extends Error {
  constructor() {
    super("The selected service is no longer available for booking.");
    this.name = "AppointmentServiceUnavailableError";
  }
}

export async function listAppointmentPage(input: unknown = {}) {
  const parsed = appointmentListInputSchema.parse(input);
  const where: Prisma.AppointmentWhereInput = {};
  const conditions: Prisma.AppointmentWhereInput[] = [];

  if (parsed.status) where.status = parsed.status;
  if (parsed.search) {
    conditions.push({
      OR: [
        {
          referenceNumber: {
            contains: parsed.search,
            mode: "insensitive",
          },
        },
        {
          patient: {
            is: {
              fullName: { contains: parsed.search, mode: "insensitive" },
            },
          },
        },
        {
          patient: {
            is: { phone: { contains: parsed.search, mode: "insensitive" } },
          },
        },
        {
          service: {
            is: { name: { contains: parsed.search, mode: "insensitive" } },
          },
        },
      ],
    });
  }
  if (parsed.dateFrom || parsed.dateTo) {
    const startAt: Prisma.AppointmentWhereInput["startAt"] = {};
    if (parsed.dateFrom) {
      startAt.gte = fromZonedTime(
        `${parsed.dateFrom}T00:00:00`,
        CLINIC_TIME_ZONE,
      );
    }
    if (parsed.dateTo) {
      startAt.lt = fromZonedTime(
        `${nextCalendarDate(parsed.dateTo)}T00:00:00`,
        CLINIC_TIME_ZONE,
      );
    }
    where.startAt = startAt;
  }
  if (conditions.length > 0) where.AND = conditions;

  if (parsed.cursor) {
    const cursorExists = await prisma.appointment.findFirst({
      where: { AND: [{ id: parsed.cursor }, where] },
      select: { id: true },
    });
    if (!cursorExists) throw new InvalidAppointmentCursorError();
  }

  const orderBy =
    parsed.direction === "previous"
      ? [{ createdAt: "asc" as const }, { id: "asc" as const }]
      : [{ createdAt: "desc" as const }, { id: "desc" as const }];
  const rows = await prisma.appointment.findMany({
    where,
    take: 21,
    ...(parsed.cursor ? { cursor: { id: parsed.cursor }, skip: 1 } : {}),
    orderBy,
    select: {
      id: true,
      referenceNumber: true,
      startAt: true,
      endAt: true,
      durationMinutes: true,
      status: true,
      patientNote: true,
      patient: { select: { fullName: true, phone: true } },
      service: { select: { name: true } },
    },
  });

  const hasMore = rows.length > 20;
  const pageItems = rows.slice(0, 20);
  const items =
    parsed.direction === "previous" ? pageItems.reverse() : pageItems;

  return {
    items,
    nextCursor:
      parsed.direction === "previous"
        ? (items.at(-1)?.id ?? null)
        : hasMore
          ? (items.at(-1)?.id ?? null)
          : null,
    previousCursor:
      parsed.direction === "previous"
        ? hasMore
          ? (items[0]?.id ?? null)
          : null
        : parsed.cursor
          ? (items[0]?.id ?? null)
          : null,
  };
}

function nextCalendarDate(value: string): string {
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(0);
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCFullYear(year, month - 1, day + 1);
  return [
    String(date.getUTCFullYear()).padStart(4, "0"),
    String(date.getUTCMonth() + 1).padStart(2, "0"),
    String(date.getUTCDate()).padStart(2, "0"),
  ].join("-");
}

export class InvalidAppointmentCursorError extends Error {
  constructor() {
    super("Appointment pagination cursor is invalid for the selected filters.");
    this.name = "InvalidAppointmentCursorError";
  }
}

export type AppointmentPage = Awaited<ReturnType<typeof listAppointmentPage>>;
export type AppointmentListFilters = Pick<
  AppointmentListInput,
  "search" | "status" | "dateFrom" | "dateTo"
>;

export type { PendingAppointmentInput };
export type { AppointmentListInput };
