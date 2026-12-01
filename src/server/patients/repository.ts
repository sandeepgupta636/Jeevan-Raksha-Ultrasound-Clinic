import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/server/db/client";
import {
  patientInputSchema,
  patientHistoryInputSchema,
  patientListInputSchema,
  type PatientInput,
} from "@/server/patients/schemas";

export async function createPatient(input: unknown) {
  const patient = patientInputSchema.parse(input);
  return prisma.patient.create({ data: patient });
}

export async function listPatientPage(input: unknown = {}) {
  const parsed = patientListInputSchema.parse(input);
  const where: Prisma.PatientWhereInput = parsed.search
    ? {
        OR: [
          { fullName: { contains: parsed.search, mode: "insensitive" } },
          { phone: { contains: parsed.search, mode: "insensitive" } },
          { email: { contains: parsed.search, mode: "insensitive" } },
        ],
      }
    : {};

  if (parsed.cursor) {
    const cursorExists = await prisma.patient.findFirst({
      where: { AND: [{ id: parsed.cursor }, where] },
      select: { id: true },
    });
    if (!cursorExists) throw new InvalidPatientCursorError();
  }

  const orderBy: Prisma.PatientOrderByWithRelationInput[] =
    parsed.direction === "previous"
      ? [{ createdAt: "asc" }, { id: "asc" }]
      : [{ createdAt: "desc" }, { id: "desc" }];
  const rows = await prisma.patient.findMany({
    where,
    take: parsed.limit + 1,
    ...(parsed.cursor ? { cursor: { id: parsed.cursor }, skip: 1 } : {}),
    orderBy,
    select: {
      id: true,
      fullName: true,
      phone: true,
      email: true,
      createdAt: true,
      _count: { select: { appointments: true } },
    },
  });

  const hasMore = rows.length > parsed.limit;
  const pageItems = rows.slice(0, parsed.limit);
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

export async function getPatientHistoryPage(input: unknown) {
  const parsed = patientHistoryInputSchema.parse(input);
  const patient = await prisma.patient.findUnique({
    where: { id: parsed.patientId },
    select: {
      id: true,
      fullName: true,
      phone: true,
      email: true,
      address: true,
      createdAt: true,
    },
  });
  if (!patient) return null;

  if (parsed.cursor) {
    const cursorExists = await prisma.appointment.findFirst({
      where: { id: parsed.cursor, patientId: parsed.patientId },
      select: { id: true },
    });
    if (!cursorExists) throw new InvalidPatientHistoryCursorError();
  }

  const orderBy: Prisma.AppointmentOrderByWithRelationInput[] =
    parsed.direction === "previous"
      ? [{ startAt: "asc" }, { id: "asc" }]
      : [{ startAt: "desc" }, { id: "desc" }];
  const rows = await prisma.appointment.findMany({
    where: { patientId: parsed.patientId },
    take: parsed.limit + 1,
    ...(parsed.cursor ? { cursor: { id: parsed.cursor }, skip: 1 } : {}),
    orderBy,
    select: {
      id: true,
      startAt: true,
      endAt: true,
      durationMinutes: true,
      status: true,
      patientNote: true,
      service: { select: { name: true } },
    },
  });

  const hasMore = rows.length > parsed.limit;
  const pageItems = rows.slice(0, parsed.limit);
  const items =
    parsed.direction === "previous" ? pageItems.reverse() : pageItems;

  return {
    patient,
    history: {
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
    },
  };
}

export class InvalidPatientHistoryCursorError extends Error {
  constructor() {
    super("Patient history cursor is invalid for this patient.");
    this.name = "InvalidPatientHistoryCursorError";
  }
}

export class InvalidPatientCursorError extends Error {
  constructor() {
    super("Patient pagination cursor is invalid for the selected search.");
    this.name = "InvalidPatientCursorError";
  }
}

export type PatientPage = Awaited<ReturnType<typeof listPatientPage>>;
export type PatientHistoryResult = NonNullable<
  Awaited<ReturnType<typeof getPatientHistoryPage>>
>;
export type PatientAppointmentPage = PatientHistoryResult["history"];
export type PatientDetails = PatientHistoryResult["patient"];

export type { PatientInput };
