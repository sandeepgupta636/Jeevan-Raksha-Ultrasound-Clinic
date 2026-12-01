import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Pool, type PoolClient } from "pg";
import {
  AppointmentStatus,
  type PrismaClient,
} from "../src/generated/prisma/client";
import { formatInTimeZone, fromZonedTime } from "date-fns-tz";
import { formatClinicDateTime } from "../src/lib/timezone";
import { toBikramSambatDate } from "../src/lib/calendar/bs-ad";
import { CLINIC_TIME_ZONE } from "../src/lib/timezone";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const appointmentStatuses = [
  AppointmentStatus.PENDING,
  AppointmentStatus.CONFIRMED,
  AppointmentStatus.CHECKED_IN,
  AppointmentStatus.COMPLETED,
  AppointmentStatus.CANCELLED,
  AppointmentStatus.NO_SHOW,
  AppointmentStatus.REJECTED,
] as const;
const blockingStatuses = [
  AppointmentStatus.PENDING,
  AppointmentStatus.CONFIRMED,
  AppointmentStatus.CHECKED_IN,
] as const;
const releasingStatuses = [
  AppointmentStatus.REJECTED,
  AppointmentStatus.CANCELLED,
  AppointmentStatus.COMPLETED,
  AppointmentStatus.NO_SHOW,
] as const;

function parseDatabaseTarget(value: string, label: string) {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`${label} must be a valid PostgreSQL connection URL.`);
  }

  if (!["postgres:", "postgresql:"].includes(url.protocol)) {
    throw new Error(`${label} must use the PostgreSQL protocol.`);
  }

  return {
    database: decodeURIComponent(url.pathname.replace(/^\/+/, "")),
    host: url.hostname.toLowerCase(),
    port: url.port || "5432",
  };
}

if (testDatabaseUrl) {
  const testTarget = parseDatabaseTarget(testDatabaseUrl, "TEST_DATABASE_URL");
  if (testTarget.database !== "jeevan_raksha_test") {
    throw new Error("TEST_DATABASE_URL must target the dedicated jeevan_raksha_test database.");
  }

  if (process.env.DATABASE_URL) {
    const developmentTarget = parseDatabaseTarget(
      process.env.DATABASE_URL,
      "DATABASE_URL",
    );
    if (developmentTarget.database === testTarget.database) {
      throw new Error("TEST_DATABASE_URL must be separate from DATABASE_URL.");
    }
  }
}

if (!testDatabaseUrl) {
  console.info("PostgreSQL integration tests skipped: set TEST_DATABASE_URL to a dedicated test database.");
}

function postgresErrorCode(error: unknown): string | undefined {
  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof error.code === "string"
  ) {
    return error.code;
  }

  return undefined;
}

async function insertAppointmentWithClient(
  client: PoolClient,
  patientId: string,
  startAt: Date,
  durationMinutes: number,
  endAt = new Date(startAt.getTime() + durationMinutes * 60_000),
): Promise<string> {
  const referenceNumber = randomUUID().replaceAll("-", "").toUpperCase();
  await client.query(
    `INSERT INTO "Appointment"
      ("id", "referenceNumber", "patientId", "startAt", "endAt", "durationMinutes", "status", "updatedAt")
     VALUES ($1, $2, $3, $4, $5, $6, 'PENDING'::"AppointmentStatus", $7)`,
    [
      randomUUID(),
      referenceNumber,
      patientId,
      startAt,
      endAt,
      durationMinutes,
      new Date(),
    ],
  );
  return referenceNumber;
}

describe.skipIf(!testDatabaseUrl)("PostgreSQL database integration", () => {
  let prisma: PrismaClient | undefined;
  let createPendingAppointment: typeof import("../src/server/appointments/repository").createPendingAppointment
    | undefined;
  let originalDuration: number | null = null;
  let hadClinicSettings = false;
  let testDatabaseVerified = false;
  const appointmentReferences: string[] = [];
  const patientIds: string[] = [];
  const adminUserIds: string[] = [];
  const serviceIds: string[] = [];
  const blockedPeriodIds: string[] = [];

  function getPrisma(): PrismaClient {
    if (!prisma) {
      throw new Error("The integration database client has not been initialized.");
    }
    return prisma;
  }

  async function createPatient(
    phone = "+977 9812345678",
    fullName = "Integration Test Patient",
    email?: string,
  ) {
    const patient = await getPrisma().patient.create({
      data: { fullName, phone, email },
    });
    patientIds.push(patient.id);
    return patient;
  }

  async function createAppointment(
    startAt: Date,
    durationMinutes: number,
    status: AppointmentStatus = AppointmentStatus.PENDING,
  ) {
    const patient = await createPatient();
    const referenceNumber = randomUUID().replaceAll("-", "").toUpperCase();
    const appointment = await getPrisma().appointment.create({
      data: {
        referenceNumber,
        patientId: patient.id,
        startAt,
        endAt: new Date(startAt.getTime() + durationMinutes * 60_000),
        durationMinutes,
        status,
      },
    });
    appointmentReferences.push(referenceNumber);
    return appointment;
  }

  async function createAdminUser() {
    const user = await getPrisma().user.create({
      data: {
        name: "Appointment Integration Admin",
        email: `appointment-admin-${randomUUID()}@example.invalid`,
        passwordHash: "integration-only-not-a-login-hash",
      },
      select: { id: true },
    });
    adminUserIds.push(user.id);
    return user;
  }

  function futureStartAt(offsetMinutes: number): Date {
    return new Date(Date.now() + 10 * 24 * 60 * 60_000 + offsetMinutes * 60_000);
  }

  beforeAll(async () => {
    if (!testDatabaseUrl) {
      throw new Error("TEST_DATABASE_URL must be configured for PostgreSQL integration tests.");
    }

    process.env.DATABASE_URL = testDatabaseUrl;
    ({ prisma } = await import("../src/server/db/client"));
    ({ createPendingAppointment } = await import("../src/server/appointments/repository"));
    await prisma.$connect();
    const database = await prisma.$queryRaw<
      Array<{ database: string; timezone: string }>
    >`
      SELECT current_database() AS database, current_setting('TimeZone') AS timezone
    `;
    if (
      database[0]?.database !== "jeevan_raksha_test" ||
      database[0]?.timezone !== "UTC"
    ) {
      throw new Error(
        "Prisma connection did not use the isolated test database and UTC timezone; tests stopped before data changes.",
      );
    }
    testDatabaseVerified = true;

    const settings = await prisma.clinicSettings.findUnique({ where: { id: "clinic" } });
    hadClinicSettings = settings !== null;
    originalDuration = settings?.defaultAppointmentDurationMinutes ?? null;
    await prisma.clinicSettings.upsert({
      where: { id: "clinic" },
      update: { defaultAppointmentDurationMinutes: 23 },
      create: {
        id: "clinic",
        timezone: "Asia/Kathmandu",
        defaultAppointmentDurationMinutes: 23,
      },
    });
  });

  afterAll(async () => {
    if (!prisma) return;
    if (!testDatabaseVerified) {
      await prisma.$disconnect();
      return;
    }

    if (appointmentReferences.length > 0) {
      const relatedPatients = await prisma.appointment.findMany({
        where: { referenceNumber: { in: appointmentReferences } },
        select: { patientId: true },
      });
      await prisma.appointment.deleteMany({
        where: { referenceNumber: { in: appointmentReferences } },
      });
      patientIds.push(...relatedPatients.map(({ patientId }) => patientId));
    }
    if (serviceIds.length > 0) {
      await prisma.service.deleteMany({ where: { id: { in: serviceIds } } });
    }
    if (blockedPeriodIds.length > 0) {
      await prisma.blockedPeriod.deleteMany({
        where: { id: { in: blockedPeriodIds } },
      });
    }
    if (patientIds.length > 0) {
      await prisma.patient.deleteMany({ where: { id: { in: patientIds } } });
    }
    if (adminUserIds.length > 0) {
      await prisma.auditLog.deleteMany({
        where: { userId: { in: adminUserIds } },
      });
      await prisma.user.deleteMany({ where: { id: { in: adminUserIds } } });
    }

    if (hadClinicSettings && originalDuration !== null) {
      await prisma.clinicSettings.update({
        where: { id: "clinic" },
        data: { defaultAppointmentDurationMinutes: originalDuration },
      });
    } else {
      await prisma.clinicSettings.deleteMany({ where: { id: "clinic" } });
    }

    await prisma.$disconnect();
  });

  it("connects to PostgreSQL", async () => {
    const result = await getPrisma().$queryRaw<
      Array<{ database: string; timezone: string }>
    >`
      SELECT current_database() AS database, current_setting('TimeZone') AS timezone
    `;
    expect(result[0]).toEqual({
      database: "jeevan_raksha_test",
      timezone: "UTC",
    });
  });

  it("creates patient records without making phone numbers unique", async () => {
    const first = await createPatient();
    const second = await createPatient();

    expect(first.phone).toBe(second.phone);
    expect(first.id).not.toBe(second.id);
  });

  it("searches and paginates distinct patient records with appointment counts", async () => {
    const { listPatientPage } =
      await import("../src/server/patients/repository");
    const searchName = `Patient Search ${randomUUID()}`;
    const emailTag = randomUUID();
    const sharedPhone = `+977 98${String(Date.now()).slice(-8)}`;
    const first = await createPatient(
      sharedPhone,
      searchName,
      `patient-${emailTag}@example.invalid`,
    );
    const second = await createPatient(sharedPhone, "Shared Phone Patient B");
    const third = await createPatient(sharedPhone, "Shared Phone Patient C");

    const startAt = futureStartAt(54_000);
    const appointment = await getPrisma().appointment.create({
      data: {
        referenceNumber: randomUUID().replaceAll("-", "").toUpperCase(),
        patientId: first.id,
        startAt,
        endAt: new Date(startAt.getTime() + 23 * 60_000),
        durationMinutes: 23,
        status: AppointmentStatus.PENDING,
      },
    });
    appointmentReferences.push(appointment.referenceNumber);

    const byName = await listPatientPage({ search: searchName });
    expect(byName.items.map(({ id }) => id)).toEqual([first.id]);
    const byEmail = await listPatientPage({ search: emailTag });
    expect(byEmail.items.map(({ id }) => id)).toEqual([first.id]);

    const firstPage = await listPatientPage({
      search: sharedPhone,
      limit: 2,
    });
    expect(firstPage.items).toHaveLength(2);
    expect(firstPage.nextCursor).toBeTruthy();
    expect(firstPage.previousCursor).toBeNull();

    const secondPage = await listPatientPage({
      search: sharedPhone,
      limit: 2,
      cursor: firstPage.nextCursor,
      direction: "next",
    });
    expect(secondPage.items).toHaveLength(1);
    expect(secondPage.previousCursor).toBeTruthy();

    const previousPage = await listPatientPage({
      search: sharedPhone,
      limit: 2,
      cursor: secondPage.previousCursor,
      direction: "previous",
    });
    expect(previousPage.items.map(({ id }) => id)).toEqual(
      firstPage.items.map(({ id }) => id),
    );

    const matchingPatients = [...firstPage.items, ...secondPage.items];
    expect(new Set(matchingPatients.map(({ id }) => id)).size).toBe(3);
    expect(matchingPatients.map(({ phone }) => phone)).toEqual([
      sharedPhone,
      sharedPhone,
      sharedPhone,
    ]);
    expect(
      matchingPatients.find(({ id }) => id === first.id)?._count.appointments,
    ).toBe(1);
    expect(
      matchingPatients
        .filter(({ id }) => id === second.id || id === third.id)
        .every(({ _count }) => _count.appointments === 0),
    ).toBe(true);
  });

  it("returns no history for a nonexistent patient", async () => {
    const { getPatientHistoryPage } =
      await import("../src/server/patients/repository");
    const result = await getPatientHistoryPage({
      patientId: randomUUID(),
      limit: 2,
    });

    expect(result).toBeNull();
  });

  it("isolates patient appointment history and paginates newest first", async () => {
    const {
      getPatientHistoryPage,
      InvalidPatientHistoryCursorError,
    } = await import("../src/server/patients/repository");
    const patient = await createPatient(
      `+977 98${String(Date.now()).slice(-8)}`,
      `History Patient ${randomUUID()}`,
    );
    const otherPatient = await createPatient(
      `+977 97${String(Date.now()).slice(-8)}`,
      `Other History Patient ${randomUUID()}`,
    );
    const service = await getPrisma().service.create({
      data: {
        name: `History Service ${randomUUID()}`,
        description: "Integration history fixture",
      },
      select: { id: true, name: true },
    });
    serviceIds.push(service.id);

    const day = 24 * 60 * 60_000;
    const patientStarts = [
      new Date(Date.now() - 3 * day),
      new Date(Date.now() - 2 * day),
      new Date(Date.now() - day),
    ];
    const patientAppointments = [];
    for (const startAt of patientStarts) {
      const appointment = await getPrisma().appointment.create({
        data: {
          referenceNumber: randomUUID().replaceAll("-", "").toUpperCase(),
          patientId: patient.id,
          serviceId: service.id,
          startAt,
          endAt: new Date(startAt.getTime() + 35 * 60_000),
          durationMinutes: 35,
          status: AppointmentStatus.COMPLETED,
        },
      });
      appointmentReferences.push(appointment.referenceNumber);
      patientAppointments.push(appointment);
    }

    const otherStartAt = new Date(Date.now() - 4 * day);
    const otherAppointment = await getPrisma().appointment.create({
      data: {
        referenceNumber: randomUUID().replaceAll("-", "").toUpperCase(),
        patientId: otherPatient.id,
        startAt: otherStartAt,
        endAt: new Date(otherStartAt.getTime() + 35 * 60_000),
        durationMinutes: 35,
        status: AppointmentStatus.COMPLETED,
      },
    });
    appointmentReferences.push(otherAppointment.referenceNumber);

    const firstPage = await getPatientHistoryPage({
      patientId: patient.id,
      limit: 2,
    });
    expect(firstPage?.history.items.map(({ id }) => id)).toEqual([
      patientAppointments[2].id,
      patientAppointments[1].id,
    ]);
    expect(firstPage?.history.items[0]?.service?.name).toBe(service.name);
    expect(firstPage?.history.nextCursor).toBeTruthy();

    const secondPage = await getPatientHistoryPage({
      patientId: patient.id,
      limit: 2,
      cursor: firstPage?.history.nextCursor,
      direction: "next",
    });
    expect(secondPage?.history.items.map(({ id }) => id)).toEqual([
      patientAppointments[0].id,
    ]);
    expect(secondPage?.history.previousCursor).toBeTruthy();

    const previousPage = await getPatientHistoryPage({
      patientId: patient.id,
      limit: 2,
      cursor: secondPage?.history.previousCursor,
      direction: "previous",
    });
    expect(previousPage?.history.items.map(({ id }) => id)).toEqual(
      firstPage?.history.items.map(({ id }) => id),
    );

    const otherHistory = await getPatientHistoryPage({
      patientId: otherPatient.id,
      limit: 2,
    });
    expect(otherHistory?.history.items.map(({ id }) => id)).toEqual([
      otherAppointment.id,
    ]);
    await expect(
      getPatientHistoryPage({
        patientId: otherPatient.id,
        limit: 2,
        cursor: firstPage?.history.nextCursor,
      }),
    ).rejects.toBeInstanceOf(InvalidPatientHistoryCursorError);
  });

  it("aggregates report counts for Kathmandu-local start-time boundaries", async () => {
    const { getAppointmentReport } =
      await import("../src/server/reports/repository");
    const patient = await createPatient(
      `+977 96${String(Date.now()).slice(-8)}`,
      `Report Fixture Patient ${randomUUID()}`,
      `report-${randomUUID()}@example.invalid`,
    );
    const serviceA = await getPrisma().service.create({
      data: {
        name: `Report Service A ${randomUUID()}`,
        description: "Report aggregation fixture",
      },
      select: { id: true, name: true },
    });
    const serviceB = await getPrisma().service.create({
      data: {
        name: `Report Service B ${randomUUID()}`,
        description: "Report aggregation fixture",
      },
      select: { id: true, name: true },
    });
    const emptyService = await getPrisma().service.create({
      data: {
        name: `Report Empty Service ${randomUUID()}`,
        description: "Report aggregation fixture",
      },
      select: { id: true, name: true },
    });
    serviceIds.push(serviceA.id, serviceB.id, emptyService.id);

    const dateFrom = "2097-05-01";
    const dateTo = "2097-05-02";
    const rangeStart = fromZonedTime(
      `${dateFrom}T00:00:00`,
      CLINIC_TIME_ZONE,
    );
    const nextDayStart = fromZonedTime(
      "2097-05-03T00:00:00",
      CLINIC_TIME_ZONE,
    );
    const rangeEndInclusive = new Date(nextDayStart.getTime() - 1);
    const reportAppointments = [
      {
        startAt: new Date(rangeStart.getTime() - 1),
        status: AppointmentStatus.COMPLETED,
        serviceId: serviceA.id,
      },
      {
        startAt: rangeStart,
        status: AppointmentStatus.PENDING,
        serviceId: serviceA.id,
      },
      {
        startAt: fromZonedTime("2097-05-01T12:00:00", CLINIC_TIME_ZONE),
        status: AppointmentStatus.CONFIRMED,
        serviceId: serviceB.id,
      },
      {
        startAt: rangeEndInclusive,
        status: AppointmentStatus.COMPLETED,
        serviceId: null,
      },
      {
        startAt: nextDayStart,
        status: AppointmentStatus.NO_SHOW,
        serviceId: serviceA.id,
      },
    ] as const;
    for (const appointment of reportAppointments) {
      const referenceNumber = randomUUID().replaceAll("-", "").toUpperCase();
      await getPrisma().appointment.create({
        data: {
          referenceNumber,
          patientId: patient.id,
          startAt: appointment.startAt,
          endAt: new Date(appointment.startAt.getTime() + 30 * 60_000),
          durationMinutes: 30,
          status: appointment.status,
          serviceId: appointment.serviceId,
        },
      });
      appointmentReferences.push(referenceNumber);
    }

    const report = await getAppointmentReport({ dateFrom, dateTo });
    const statusCounts = new Map(
      report.statusCounts.map(({ status, count }) => [status, count]),
    );
    const serviceCounts = new Map(
      report.serviceCounts.map(({ service, count }) => [service, count]),
    );

    expect(report.timezone).toBe(CLINIC_TIME_ZONE);
    expect(report.totalAppointments).toBe(3);
    expect(statusCounts.get(AppointmentStatus.PENDING)).toBe(1);
    expect(statusCounts.get(AppointmentStatus.CONFIRMED)).toBe(1);
    expect(statusCounts.get(AppointmentStatus.COMPLETED)).toBe(1);
    expect(statusCounts.get(AppointmentStatus.NO_SHOW)).toBe(0);
    expect(serviceCounts.get(serviceA.name)).toBe(1);
    expect(serviceCounts.get(serviceB.name)).toBe(1);
    expect(serviceCounts.get(emptyService.name)).toBe(0);
    expect(serviceCounts.get("No service recorded")).toBe(1);
    expect(report).not.toHaveProperty("appointments");
    expect(JSON.stringify(report)).not.toContain(patient.phone);
    expect(JSON.stringify(report)).not.toContain(patient.fullName);
  });

  it("uses configured durations, creates PENDING appointments, and retains them", async () => {
    if (!createPendingAppointment) {
      throw new Error("Appointment persistence has not been initialized.");
    }

    const first = await createPendingAppointment({
      patient: { fullName: "Configured Duration Patient", phone: "+977 9812345678" },
      startAt: futureStartAt(0),
    });
    expect(first.status).toBe(AppointmentStatus.PENDING);
    expect(first.durationMinutes).toBe(23);
    expect(first.endAt.getTime() - first.startAt.getTime()).toBe(23 * 60_000);
    appointmentReferences.push(first.referenceNumber);

    await getPrisma().clinicSettings.update({
      where: { id: "clinic" },
      data: { defaultAppointmentDurationMinutes: 47 },
    });
    const second = await createPendingAppointment({
      patient: { fullName: "Configured Duration Patient", phone: "+977 9812345678" },
      startAt: futureStartAt(60),
    });
    expect(second.durationMinutes).toBe(47);
    expect(second.endAt.getTime() - second.startAt.getTime()).toBe(47 * 60_000);
    appointmentReferences.push(second.referenceNumber);

    await new Promise((resolve) => setTimeout(resolve, 50));
    const persisted = await getPrisma().appointment.findUniqueOrThrow({
      where: { id: first.id },
    });
    expect(persisted.status).toBe(AppointmentStatus.PENDING);
  });

  it("audits service changes and snapshots per-service duration on new bookings", async () => {
    const [{ saveService }, { serviceInputSchema }] = await Promise.all([
      import("../src/server/settings/repository"),
      import("../src/server/settings/schemas"),
    ]);
    const admin = await createAdminUser();
    const created = await saveService(
      serviceInputSchema.parse({
        name: `Service duration ${randomUUID()}`,
        description: "Test-only service description",
        durationMinutes: "19",
        displayOrder: "9",
        isActive: false,
      }),
      undefined,
      admin.id,
    );
    serviceIds.push(created.id);
    expect(created.durationMinutes).toBe(19);

    const activated = await saveService(
      serviceInputSchema.parse({
        name: created.name,
        description: created.description,
        durationMinutes: "37",
        displayOrder: "9",
        isActive: true,
      }),
      created.id,
      admin.id,
    );
    expect(activated.durationMinutes).toBe(37);
    expect(activated.isActive).toBe(true);

    if (!createPendingAppointment) {
      throw new Error("Appointment persistence has not been initialized.");
    }
    const appointment = await createPendingAppointment({
      patient: {
        fullName: "Service Duration Snapshot",
        phone: `+977 98${String(10_000_000 + Math.floor(Math.random() * 90_000_000))}`,
      },
      serviceId: created.id,
      startAt: futureStartAt(50_000),
    });
    appointmentReferences.push(appointment.referenceNumber);
    expect(appointment.durationMinutes).toBe(37);
    expect(appointment.endAt.getTime() - appointment.startAt.getTime()).toBe(
      37 * 60_000,
    );

    const logs = await getPrisma().auditLog.findMany({
      where: {
        userId: admin.id,
        entityType: "Service",
        entityId: created.id,
      },
      select: { action: true, details: true },
      orderBy: { createdAt: "asc" },
    });
    expect(logs).toHaveLength(2);
    expect(logs.map(({ action }) => action)).toEqual([
      "SERVICE_CREATED",
      "SERVICE_UPDATED",
    ]);
    expect(logs[1]?.details).toEqual({
      changedFields: ["durationMinutes", "isActive"],
    });
  });

  it("audits booking-toggle changes and public service listing reflects the saved state", async () => {
    const [{ saveClinicSettings }, { clinicSettingsInputSchema }] =
      await Promise.all([
        import("../src/server/settings/repository"),
        import("../src/server/settings/schemas"),
      ]);
    const { BookingUnavailableError, listPublicBookingServices } =
      await import("../src/server/booking/availability");
    const admin = await createAdminUser();
    const database = getPrisma();
    const original = await database.clinicSettings.findUniqueOrThrow({
      where: { id: "clinic" },
    });

    try {
      const input = clinicSettingsInputSchema.parse({
        timezone: CLINIC_TIME_ZONE,
        defaultAppointmentDurationMinutes:
          original.defaultAppointmentDurationMinutes,
        minimumAdvanceMinutes: original.minimumAdvanceMinutes,
        maximumAdvanceDays: original.maximumAdvanceDays,
        calendarDisplayPreference:
          original.calendarDisplayPreference === "AD" ? "BS" : "AD",
        bookingEnabled: false,
      });
      await saveClinicSettings(input, admin.id);
      await expect(listPublicBookingServices()).rejects.toBeInstanceOf(
        BookingUnavailableError,
      );

      const audit = await database.auditLog.findFirstOrThrow({
        where: {
          userId: admin.id,
          entityType: "ClinicSettings",
          entityId: "clinic",
          action: "CLINIC_SETTINGS_UPDATED",
        },
        select: { details: true },
      });
      expect(audit.details).toMatchObject({
        changedFields: [
          "calendarDisplayPreference",
          ...(original.bookingEnabled ? ["bookingEnabled"] : []),
        ],
      });
    } finally {
      await database.clinicSettings.update({
        where: { id: "clinic" },
        data: {
          timezone: original.timezone,
          defaultAppointmentDurationMinutes:
            original.defaultAppointmentDurationMinutes,
          minimumAdvanceMinutes: original.minimumAdvanceMinutes,
          maximumAdvanceDays: original.maximumAdvanceDays,
          calendarDisplayPreference: original.calendarDisplayPreference,
          bookingEnabled: original.bookingEnabled,
          updatedById: original.updatedById,
        },
      });
    }
  });

  it("audits blocked-period creation and removal without overlapping reservations", async () => {
    const { createBlockedPeriod, deleteBlockedPeriod } =
      await import("../src/server/settings/repository");
    const { blockedPeriodInputSchema } =
      await import("../src/server/settings/schemas");
    const admin = await createAdminUser();
    const input = blockedPeriodInputSchema.parse({
      startDate: "2045-06-07",
      startTime: "10:00",
      endDate: "2045-06-07",
      endTime: "11:30",
      reason: "Test-only closure",
    });
    const startDateTime = fromZonedTime(
      `${input.startDate}T${input.startTime}:00`,
      CLINIC_TIME_ZONE,
    );
    const endDateTime = fromZonedTime(
      `${input.endDate}T${input.endTime}:00`,
      CLINIC_TIME_ZONE,
    );
    const conflictingAppointment = await createAppointment(
      fromZonedTime("2045-06-07T10:30:00", CLINIC_TIME_ZONE),
      20,
      AppointmentStatus.PENDING,
    );
    await expect(
      createBlockedPeriod(
        input,
        startDateTime,
        endDateTime,
        admin.id,
      ),
    ).rejects.toThrow("overlaps a reserved appointment");

    const safeInput = blockedPeriodInputSchema.parse({
      startDate: "2045-06-08",
      startTime: "10:00",
      endDate: "2045-06-08",
      endTime: "11:30",
      reason: "Test-only closure",
    });
    const safeStart = fromZonedTime(
      `${safeInput.startDate}T${safeInput.startTime}:00`,
      CLINIC_TIME_ZONE,
    );
    const safeEnd = fromZonedTime(
      `${safeInput.endDate}T${safeInput.endTime}:00`,
      CLINIC_TIME_ZONE,
    );
    const created = await createBlockedPeriod(
      safeInput,
      safeStart,
      safeEnd,
      admin.id,
    );
    blockedPeriodIds.push(created.id);
    expect(created.startDateTime.toISOString()).toBe(safeStart.toISOString());

    await deleteBlockedPeriod(created.id, admin.id);
    const logs = await getPrisma().auditLog.findMany({
      where: {
        userId: admin.id,
        entityType: "BlockedPeriod",
        entityId: created.id,
      },
      select: { action: true },
      orderBy: { createdAt: "asc" },
    });
    expect(logs.map(({ action }) => action)).toEqual([
      "BLOCKED_PERIOD_CREATED",
      "BLOCKED_PERIOD_DELETED",
    ]);
    expect(conflictingAppointment.status).toBe(AppointmentStatus.PENDING);
  });

  it("prevents working-hours changes that would invalidate reserved appointments", async () => {
    const { saveWorkingHoursWeek, SettingsConflictError } =
      await import("../src/server/settings/repository");
    const { workingHoursWeekSchema } =
      await import("../src/server/settings/schemas");
    const admin = await createAdminUser();
    const appointment = await createAppointment(
      futureStartAt(56_000),
      25,
      AppointmentStatus.PENDING,
    );
    const closedWeek = workingHoursWeekSchema.parse(
      Array.from({ length: 7 }, (_, dayOfWeek) => ({
        dayOfWeek,
        isOpen: false,
      })),
    );

    await expect(
      saveWorkingHoursWeek(closedWeek, admin.id),
    ).rejects.toBeInstanceOf(SettingsConflictError);
    const unchangedAppointment = await getPrisma().appointment.findUniqueOrThrow({
      where: { id: appointment.id },
      select: { status: true, startAt: true, endAt: true },
    });
    expect(unchangedAppointment).toMatchObject({
      status: AppointmentStatus.PENDING,
      startAt: appointment.startAt,
      endAt: appointment.endAt,
    });
  });

  it("enforces the PostgreSQL appointment status enum", async () => {
    for (const [index, status] of appointmentStatuses.entries()) {
      const appointment = await createAppointment(
        futureStartAt(1440 + index * 40),
        20,
        status,
      );
      expect(appointment.status).toBe(status);
    }

    const rejected = await createAppointment(
      futureStartAt(1800),
      20,
      AppointmentStatus.REJECTED,
    );
    expect(rejected.status).toBe(AppointmentStatus.REJECTED);
    const replacement = await createAppointment(
      new Date(rejected.startAt.getTime() + 10 * 60_000),
      10,
    );
    expect(replacement.status).toBe(AppointmentStatus.PENDING);
    await expect(
      getPrisma().$executeRaw`UPDATE "Appointment" SET "status" = 'INVALID'::"AppointmentStatus" WHERE "id" = ${rejected.id}`,
    ).rejects.toBeDefined();
  });

  it("applies only approved status changes and audits each change atomically", async () => {
    const { transitionAppointmentStatus } =
      await import("../src/server/appointments/admin");
    const admin = await createAdminUser();
    const startAt = new Date("2031-02-03T03:15:00.000Z");
    const transitionCases = [
      [AppointmentStatus.PENDING, AppointmentStatus.CONFIRMED],
      [AppointmentStatus.PENDING, AppointmentStatus.REJECTED],
      [AppointmentStatus.PENDING, AppointmentStatus.CANCELLED],
      [AppointmentStatus.CONFIRMED, AppointmentStatus.CHECKED_IN],
      [AppointmentStatus.CONFIRMED, AppointmentStatus.CANCELLED],
      [AppointmentStatus.CONFIRMED, AppointmentStatus.NO_SHOW],
      [AppointmentStatus.CHECKED_IN, AppointmentStatus.COMPLETED],
    ] as const;
    const changedAppointments: Array<{
      id: string;
      startAt: Date;
      initialStatus: AppointmentStatus;
      targetStatus: AppointmentStatus;
    }> = [];

    for (const [index, [initialStatus, targetStatus]] of transitionCases.entries()) {
      const appointment = await createAppointment(
        new Date(startAt.getTime() + index * 60 * 60_000),
        20,
        initialStatus,
      );
      if (targetStatus === AppointmentStatus.NO_SHOW) {
        await expect(
          transitionAppointmentStatus(
            {
              appointmentId: appointment.id,
              expectedStatus: initialStatus,
              targetStatus,
            },
            admin.id,
            new Date(appointment.startAt.getTime() + 15 * 60_000 - 1),
          ),
        ).rejects.toThrow("only 15 minutes");
      }

      const changedAt =
        targetStatus === AppointmentStatus.NO_SHOW
          ? new Date(appointment.startAt.getTime() + 15 * 60_000)
          : new Date(appointment.startAt.getTime());
      await expect(
        transitionAppointmentStatus(
          {
            appointmentId: appointment.id,
            expectedStatus: initialStatus,
            targetStatus,
          },
          admin.id,
          changedAt,
        ),
      ).resolves.toMatchObject({ appointmentId: appointment.id, status: targetStatus });
      changedAppointments.push({
        id: appointment.id,
        startAt: appointment.startAt,
        initialStatus,
        targetStatus,
      });
    }

    const checkedIn = await createAppointment(
      new Date(startAt.getTime() + transitionCases.length * 60 * 60_000),
      20,
      AppointmentStatus.CHECKED_IN,
    );
    await expect(
      transitionAppointmentStatus(
        {
          appointmentId: checkedIn.id,
          expectedStatus: AppointmentStatus.CHECKED_IN,
          targetStatus: AppointmentStatus.NO_SHOW,
        },
        admin.id,
        new Date(checkedIn.startAt.getTime() + 60 * 60_000),
      ),
    ).rejects.toThrow("not allowed");

    const terminalStatuses = new Set<AppointmentStatus>([
        AppointmentStatus.REJECTED,
        AppointmentStatus.CANCELLED,
        AppointmentStatus.COMPLETED,
        AppointmentStatus.NO_SHOW,
    ]);
    for (const appointment of changedAppointments.filter(({ targetStatus }) =>
      terminalStatuses.has(targetStatus),
    )) {
      await expect(
        transitionAppointmentStatus(
          {
            appointmentId: appointment.id,
            expectedStatus: appointment.targetStatus,
            targetStatus: AppointmentStatus.PENDING,
          },
          admin.id,
          new Date(appointment.startAt.getTime()),
        ),
      ).rejects.toThrow("not allowed");
    }

    const auditRows = await getPrisma().auditLog.findMany({
      where: {
        userId: admin.id,
        entityType: "Appointment",
        entityId: { in: changedAppointments.map(({ id }) => id) },
      },
      select: { entityId: true, action: true, details: true },
    });
    expect(auditRows).toHaveLength(transitionCases.length);
    for (const appointment of changedAppointments) {
      expect(auditRows).toContainEqual({
        entityId: appointment.id,
        action: "APPOINTMENT_STATUS_CHANGED",
        details: {
          fromStatus: appointment.initialStatus,
          toStatus: appointment.targetStatus,
        },
      });
    }

    const checkedInAfter = await getPrisma().appointment.findUniqueOrThrow({
      where: { id: checkedIn.id },
      select: { status: true },
    });
    expect(checkedInAfter.status).toBe(AppointmentStatus.CHECKED_IN);
  });

  it("allows only one concurrent admin status action to win", async () => {
    const { transitionAppointmentStatus } =
      await import("../src/server/appointments/admin");
    const admin = await createAdminUser();
    const appointment = await createAppointment(
      futureStartAt(40_000),
      20,
      AppointmentStatus.PENDING,
    );

    const outcomes = await Promise.allSettled([
      transitionAppointmentStatus(
        {
          appointmentId: appointment.id,
          expectedStatus: AppointmentStatus.PENDING,
          targetStatus: AppointmentStatus.CONFIRMED,
        },
        admin.id,
      ),
      transitionAppointmentStatus(
        {
          appointmentId: appointment.id,
          expectedStatus: AppointmentStatus.PENDING,
          targetStatus: AppointmentStatus.CANCELLED,
        },
        admin.id,
      ),
    ]);

    expect(outcomes.filter(({ status }) => status === "fulfilled")).toHaveLength(1);
    expect(outcomes.filter(({ status }) => status === "rejected")).toHaveLength(1);
    const finalAppointment = await getPrisma().appointment.findUniqueOrThrow({
      where: { id: appointment.id },
      select: { status: true },
    });
    const auditCount = await getPrisma().auditLog.count({
      where: {
        userId: admin.id,
        entityType: "Appointment",
        entityId: appointment.id,
        action: "APPOINTMENT_STATUS_CHANGED",
      },
    });
    expect([
      AppointmentStatus.CONFIRMED,
      AppointmentStatus.CANCELLED,
    ]).toContain(finalAppointment.status);
    expect(auditCount).toBe(1);
  });

  it("searches and filters appointments with bidirectional pagination", async () => {
    const { listAppointmentPage } =
      await import("../src/server/appointments/repository");
    const searchTerm = `Admin Search ${randomUUID()}`;
    const patient = await createPatient(
      "+977 9800000099",
      searchTerm,
    );
    const firstStart = fromZonedTime(
      "2040-02-03T00:30:00",
      CLINIC_TIME_ZONE,
    );
    for (let index = 0; index < 21; index += 1) {
      const startAt = new Date(firstStart.getTime() + index * 30 * 60_000);
      const referenceNumber = randomUUID().replaceAll("-", "").toUpperCase();
      await getPrisma().appointment.create({
        data: {
          referenceNumber,
          patientId: patient.id,
          startAt,
          endAt: new Date(startAt.getTime() + 20 * 60_000),
          durationMinutes: 20,
          status: AppointmentStatus.PENDING,
        },
      });
      appointmentReferences.push(referenceNumber);
    }

    const outsideStart = fromZonedTime(
      "2040-02-04T00:00:00",
      CLINIC_TIME_ZONE,
    );
    const outsideReference = randomUUID().replaceAll("-", "").toUpperCase();
    await getPrisma().appointment.create({
      data: {
        referenceNumber: outsideReference,
        patientId: patient.id,
        startAt: outsideStart,
        endAt: new Date(outsideStart.getTime() + 20 * 60_000),
        durationMinutes: 20,
        status: AppointmentStatus.PENDING,
      },
    });
    appointmentReferences.push(outsideReference);

    const filters = {
      search: searchTerm,
      status: AppointmentStatus.PENDING,
      dateFrom: "2040-02-03",
      dateTo: "2040-02-03",
    };
    const firstPage = await listAppointmentPage(filters);
    expect(firstPage.items).toHaveLength(20);
    expect(firstPage.items.every(({ patient: itemPatient }) =>
      itemPatient.fullName === searchTerm,
    )).toBe(true);
    expect(firstPage.nextCursor).toBeTruthy();
    expect(firstPage.previousCursor).toBeNull();
    expect(firstPage.items.map(({ referenceNumber }) => referenceNumber)).not.toContain(
      outsideReference,
    );

    const nextCursor = firstPage.nextCursor;
    if (!nextCursor) throw new Error("Expected a second appointment page.");
    const secondPage = await listAppointmentPage({
      ...filters,
      cursor: nextCursor,
      direction: "next",
    });
    expect(secondPage.items).toHaveLength(1);
    expect(secondPage.previousCursor).toBeTruthy();
    expect(secondPage.nextCursor).toBeNull();

    const previousCursor = secondPage.previousCursor;
    if (!previousCursor) throw new Error("Expected a previous appointment page.");
    const previousPage = await listAppointmentPage({
      ...filters,
      cursor: previousCursor,
      direction: "previous",
    });
    expect(previousPage.items.map(({ id }) => id)).toEqual(
      firstPage.items.map(({ id }) => id),
    );
    expect(previousPage.nextCursor).toBeTruthy();
    expect(previousPage.previousCursor).toBeNull();
  });

  it("derives dashboard statistics and calendar details from persisted appointments", async () => {
    const { getAdminCalendarData, getAdminDashboardData } = await import(
      "../src/server/appointments/dashboard"
    );
    const todayAD = formatInTimeZone(new Date(), CLINIC_TIME_ZONE, "yyyy-MM-dd");
    const todayStart = fromZonedTime(
      `${todayAD}T12:00:00`,
      CLINIC_TIME_ZONE,
    );
    await createAppointment(todayStart, 30, AppointmentStatus.PENDING);

    const upcoming = await createAppointment(
      futureStartAt(120),
      30,
      AppointmentStatus.CONFIRMED,
    );
    await createAppointment(
      futureStartAt(300),
      30,
      AppointmentStatus.CHECKED_IN,
    );
    const dashboard = await getAdminDashboardData();

    expect(dashboard.todayCount).toBeGreaterThanOrEqual(1);
    expect(dashboard.pendingCount).toBeGreaterThanOrEqual(1);
    expect(dashboard.confirmedCount).toBeGreaterThanOrEqual(1);
    expect(dashboard.checkedInCount).toBeGreaterThanOrEqual(1);
    expect(
      dashboard.upcomingAppointments.some(
        ({ referenceNumber }) => referenceNumber === upcoming.referenceNumber,
      ),
    ).toBe(true);

    const upcomingDate = formatInTimeZone(
      upcoming.startAt,
      CLINIC_TIME_ZONE,
      "yyyy-MM-dd",
    );
    const calendar = await getAdminCalendarData({
      date: upcomingDate,
      view: "day",
    });
    expect(calendar.calendarAppointments).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ status: AppointmentStatus.CONFIRMED }),
      ]),
    );
    expect(calendar.selectedAppointments).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          referenceNumber: upcoming.referenceNumber,
          patient: { fullName: "Integration Test Patient" },
        }),
      ]),
    );
  });

  it.each([
    ...blockingStatuses,
  ])("rejects overlap with %s appointments", async (status) => {
    const startAt = futureStartAt(
      10_000 + blockingStatuses.indexOf(status) * 60,
    );
    await createAppointment(startAt, 30, status);

    await expect(
      createAppointment(new Date(startAt.getTime() + 15 * 60_000), 20),
    ).rejects.toBeDefined();
  });

  it.each([...releasingStatuses])(
    "releases the interval after %s",
    async (status) => {
      const startAt = futureStartAt(
        20_000 + releasingStatuses.indexOf(status) * 60,
      );
      await createAppointment(startAt, 30, status);

      const replacement = await createAppointment(
        new Date(startAt.getTime() + 10 * 60_000),
        20,
      );
      expect(replacement.status).toBe(AppointmentStatus.PENDING);
    },
  );

  it("allows adjacent appointments at the half-open interval boundary", async () => {
    const startAt = futureStartAt(30_000);
    const first = await createAppointment(startAt, 30);
    const adjacent = await createAppointment(first.endAt, 20);

    expect(adjacent.startAt.getTime()).toBe(first.endAt.getTime());
    expect(adjacent.endAt.getTime() - adjacent.startAt.getTime()).toBe(
      20 * 60_000,
    );
  });

  it("rejects invalid appointment intervals and duration constraints", async () => {
    const patient = await createPatient();
    const startAt = futureStartAt(31_000);
    const pool = new Pool({ connectionString: testDatabaseUrl, max: 1 });
    const client = await pool.connect();
    try {
      await expect(
        insertAppointmentWithClient(
          client,
          patient.id,
          startAt,
          20,
          new Date(startAt.getTime() + 15 * 60_000),
        ),
      ).rejects.toMatchObject({ code: "23514" });

      await expect(
        insertAppointmentWithClient(
          client,
          patient.id,
          startAt,
          0,
          new Date(startAt.getTime() + 1),
        ),
      ).rejects.toMatchObject({ code: "23514" });
    } finally {
      client.release();
      await pool.end();
    }
  });

  it("stores UTC instants and formats a Kathmandu midnight appointment correctly", async () => {
    const startAt = new Date(Date.UTC(2031, 0, 1, 18, 15));
    const appointment = await createAppointment(startAt, 30);
    const persisted = await getPrisma().appointment.findUniqueOrThrow({
      where: { id: appointment.id },
    });
    const pool = new Pool({ connectionString: testDatabaseUrl, max: 1 });
    const client = await pool.connect();
    try {
      const actualInstants = await client.query(
        `SELECT
          to_char("startAt" AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS start_utc,
          to_char("endAt" AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS end_utc,
          to_char("startAt" AT TIME ZONE 'Asia/Kathmandu', 'YYYY-MM-DD HH24:MI') AS start_kathmandu
         FROM "Appointment"
         WHERE "referenceNumber" = $1`,
        [appointment.referenceNumber],
      );

      expect(persisted.startAt.toISOString()).toBe("2031-01-01T18:15:00.000Z");
      expect(persisted.endAt.toISOString()).toBe("2031-01-01T18:45:00.000Z");
      expect(actualInstants.rows[0]).toEqual({
        start_utc: "2031-01-01T18:15:00.000Z",
        end_utc: "2031-01-01T18:45:00.000Z",
        start_kathmandu: "2031-01-02 00:00",
      });
      expect(formatClinicDateTime(persisted.startAt)).toContain(
        "2 Jan 2031 at 12:00 AM",
      );
    } finally {
      client.release();
      await pool.end();
    }
  });

  it("allows only one simultaneous overlapping reservation to commit", async () => {
    const startAt = futureStartAt(32_000);
    const durationMinutes = 30;
    const [firstPatient, secondPatient] = await Promise.all([
      createPatient("+977 9800000001"),
      createPatient("+977 9800000002"),
    ]);
    const pool = new Pool({ connectionString: testDatabaseUrl, max: 3 });
    const firstClient = await pool.connect();
    const secondClient = await pool.connect();
    const observer = await pool.connect();
    let firstInTransaction = false;
    let secondInTransaction = false;
    let secondAttempt:
      | Promise<
          | { success: true; referenceNumber: string }
          | { success: false; error: unknown }
        >
      | undefined;

    try {
      await firstClient.query("BEGIN");
      firstInTransaction = true;
      await secondClient.query("BEGIN");
      secondInTransaction = true;

      const firstReference = await insertAppointmentWithClient(
        firstClient,
        firstPatient.id,
        startAt,
        durationMinutes,
      );
      const backend = await secondClient.query(
        "SELECT pg_backend_pid() AS pid",
      );
      const secondPid = Number(backend.rows[0]?.pid);
      const currentSecondAttempt = insertAppointmentWithClient(
        secondClient,
        secondPatient.id,
        startAt,
        durationMinutes,
      ).then(
        (referenceNumber) => ({ success: true as const, referenceNumber }),
        (error: unknown) => ({ success: false as const, error }),
      );
      secondAttempt = currentSecondAttempt;

      let observedLockWait = false;
      for (let attempt = 0; attempt < 100; attempt += 1) {
        const activity = await observer.query(
          "SELECT wait_event_type FROM pg_stat_activity WHERE pid = $1",
          [secondPid],
        );
        if (activity.rows[0]?.wait_event_type === "Lock") {
          observedLockWait = true;
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, 20));
      }

      await firstClient.query("COMMIT");
      firstInTransaction = false;
      appointmentReferences.push(firstReference);

      const secondResult = await currentSecondAttempt;
      await secondClient.query("ROLLBACK");
      secondInTransaction = false;

      expect(observedLockWait).toBe(true);
      expect(secondResult.success).toBe(false);
      if (!secondResult.success) {
        expect(postgresErrorCode(secondResult.error)).toBe("23P01");
      }

      const overlapCounts = await observer.query(
        `SELECT
          count(*)::int AS overlapping_count,
          count(*) FILTER (WHERE "referenceNumber" = $3)::int AS first_count
         FROM "Appointment"
         WHERE "status" IN (
           'PENDING'::"AppointmentStatus",
           'CONFIRMED'::"AppointmentStatus",
           'CHECKED_IN'::"AppointmentStatus"
         )
           AND tstzrange("startAt", "endAt", '[)')
             && tstzrange($1::timestamptz, $2::timestamptz, '[)')`,
        [
          startAt,
          new Date(startAt.getTime() + durationMinutes * 60_000),
          firstReference,
        ],
      );
      expect(overlapCounts.rows[0]?.overlapping_count).toBe(1);
      expect(overlapCounts.rows[0]?.first_count).toBe(1);
    } finally {
      if (firstInTransaction) await firstClient.query("ROLLBACK");
      if (secondInTransaction) await secondClient.query("ROLLBACK");
      if (secondAttempt) await secondAttempt;
      firstClient.release();
      secondClient.release();
      observer.release();
      await pool.end();
    }
  });

  it("allows different non-overlapping appointments to commit concurrently", async () => {
    const firstStart = futureStartAt(33_000);
    const secondStart = new Date(firstStart.getTime() + 60 * 60_000);
    const [firstPatient, secondPatient] = await Promise.all([
      createPatient("+977 9800000003"),
      createPatient("+977 9800000004"),
    ]);
    const pool = new Pool({ connectionString: testDatabaseUrl, max: 2 });
    const firstClient = await pool.connect();
    const secondClient = await pool.connect();
    let firstInTransaction = false;
    let secondInTransaction = false;

    try {
      await firstClient.query("BEGIN");
      firstInTransaction = true;
      await secondClient.query("BEGIN");
      secondInTransaction = true;

      const references = await Promise.all([
        insertAppointmentWithClient(
          firstClient,
          firstPatient.id,
          firstStart,
          30,
        ),
        insertAppointmentWithClient(
          secondClient,
          secondPatient.id,
          secondStart,
          30,
        ),
      ]);
      appointmentReferences.push(...references);

      await Promise.all([
        firstClient.query("COMMIT"),
        secondClient.query("COMMIT"),
      ]);
      firstInTransaction = false;
      secondInTransaction = false;

      const committed = await getPrisma().appointment.findMany({
        where: { referenceNumber: { in: references } },
        select: { referenceNumber: true },
      });
      expect(committed).toHaveLength(2);
    } finally {
      if (firstInTransaction) await firstClient.query("ROLLBACK");
      if (secondInTransaction) await secondClient.query("ROLLBACK");
      firstClient.release();
      secondClient.release();
      await pool.end();
    }
  });

  it("serves configured availability and safely persists public booking requests", async () => {
    const database = getPrisma();
    const originalSettings = await database.clinicSettings.findUnique({
      where: { id: "clinic" },
    });
    const bookingDate = formatInTimeZone(
      new Date(Date.now() + 1 * 86_400_000),
      CLINIC_TIME_ZONE,
      "yyyy-MM-dd",
    );
    const [year, month, day] = bookingDate.split("-").map(Number);
    const dayOfWeek = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
    const originalWorkingHours = await database.workingHours.findUnique({
      where: { dayOfWeek },
    });
    const appointmentRefs: string[] = [];
    const fixturePatientIds: string[] = [];
    const blockedPeriodIds: string[] = [];
    let serviceId: string | null = null;
    let durationServiceId: string | null = null;
    const rateLimitModule = await import("../src/server/booking/rate-limit");
    const rateLimitIp = "198.51.100.55";
    const rateLimitKey = rateLimitModule.getPublicBookingRateLimitKey(
      "submission",
      rateLimitIp,
    );

    try {
      const service = await database.service.create({
        data: {
          name: `Integration booking service ${randomUUID()}`,
          description: "Test-only service",
          isActive: true,
          displayOrder: 1,
        },
      });
      serviceId = service.id;
      const durationService = await database.service.create({
        data: {
          name: `Integration duration-specific service ${randomUUID()}`,
          description: "Test-only service",
          durationMinutes: 17,
          isActive: true,
          displayOrder: 2,
        },
      });
      durationServiceId = durationService.id;
      await database.clinicSettings.upsert({
        where: { id: "clinic" },
        update: {
          defaultAppointmentDurationMinutes: 30,
          minimumAdvanceMinutes: null,
          maximumAdvanceDays: null,
          bookingEnabled: true,
        },
        create: {
          id: "clinic",
          timezone: CLINIC_TIME_ZONE,
          defaultAppointmentDurationMinutes: 30,
          bookingEnabled: true,
        },
      });
      await database.workingHours.upsert({
        where: { dayOfWeek },
        update: {
          isOpen: true,
          openingTime: new Date(Date.UTC(1970, 0, 1, 8, 0)),
          closingTime: new Date(Date.UTC(1970, 0, 1, 14, 0)),
        },
        create: {
          dayOfWeek,
          isOpen: true,
          openingTime: new Date(Date.UTC(1970, 0, 1, 8, 0)),
          closingTime: new Date(Date.UTC(1970, 0, 1, 14, 0)),
        },
      });

      const {
        getAvailableBookingTimes,
        listPublicBookingServices,
        localDateTimeToInstant,
      } = await import("../src/server/booking/availability");
      const {
        AppointmentSlotUnavailableError,
        BookingIdempotencyConflictError,
        submitPublicBooking,
      } = await import("../src/server/booking/service");
      const publicServices = await listPublicBookingServices();
      expect(publicServices.map(({ id }) => id)).toContain(service.id);

      const bookingDateBs = toBikramSambatDate(bookingDate);
      const initialAvailability = await getAvailableBookingTimes(
        { calendarSystem: "BS", date: bookingDateBs },
        database,
      );
      expect(initialAvailability.durationMinutes).toBe(30);
      expect(initialAvailability.timezone).toBe(CLINIC_TIME_ZONE);
      expect(initialAvailability.slots.map(({ localTime }) => localTime)).toContain(
        "08:30",
      );
      expect(initialAvailability.slots[0]?.startAt).toBe(
        localDateTimeToInstant(bookingDate, "08:00").toISOString(),
      );

      const serviceSpecificAvailability = await getAvailableBookingTimes(
        {
          calendarSystem: "BS",
          date: bookingDateBs,
        },
        database,
      );
      expect(serviceSpecificAvailability.durationMinutes).toBe(30);
      expect(
        new Date(serviceSpecificAvailability.slots[0]!.endAt).getTime() -
          new Date(serviceSpecificAvailability.slots[0]!.startAt).getTime(),
      ).toBe(30 * 60_000);
      const serviceSpecificBooking = await submitPublicBooking(
        {
          patient: {
            fullName: "Service Specific Booking Patient",
            phone: `+977 98${String(10_000_000 + Math.floor(Math.random() * 90_000_000))}`,
            address: "Test-only address",
          },
          scanReason: "Test-only scan reason",
          calendarSystem: "BS",
          date: bookingDateBs,
          time: "08:00",
        },
        randomUUID(),
      );
      appointmentRefs.push(serviceSpecificBooking.appointment.referenceNumber);
      expect(serviceSpecificBooking.appointment.durationMinutes).toBe(30);
      const serviceSpecificPersisted =
        await database.appointment.findUniqueOrThrow({
          where: {
            referenceNumber: serviceSpecificBooking.appointment.referenceNumber,
          },
          select: {
            patientNote: true,
            patient: { select: { address: true } },
          },
        });
      expect(serviceSpecificPersisted.patient.address).toBe("Test-only address");
      expect(serviceSpecificPersisted.patientNote).toBe("Test-only scan reason");

      const bsAvailability = await getAvailableBookingTimes(
        { calendarSystem: "BS", date: bookingDateBs },
        database,
      );
      expect(bsAvailability.dateAD).toBe(bookingDate);
      expect(bsAvailability.dateBS).toBe(bookingDateBs);

      const blockedPeriod = await database.blockedPeriod.create({
        data: {
          startDateTime: localDateTimeToInstant(bookingDate, "08:30"),
          endDateTime: localDateTimeToInstant(bookingDate, "09:00"),
          reason: "Test-only blocked interval",
        },
      });
      blockedPeriodIds.push(blockedPeriod.id);
      const blockedAvailability = await getAvailableBookingTimes(
        { calendarSystem: "BS", date: bookingDateBs },
        database,
      );
      expect(
        blockedAvailability.slots.map(({ localTime }) => localTime),
      ).not.toContain("08:30");

      const statusDates = [
        AppointmentStatus.PENDING,
        AppointmentStatus.CONFIRMED,
        AppointmentStatus.CHECKED_IN,
        AppointmentStatus.REJECTED,
        AppointmentStatus.CANCELLED,
        AppointmentStatus.COMPLETED,
        AppointmentStatus.NO_SHOW,
      ];
      const blocking = new Set<AppointmentStatus>([
        AppointmentStatus.PENDING,
        AppointmentStatus.CONFIRMED,
        AppointmentStatus.CHECKED_IN,
      ]);

      for (const [index, status] of statusDates.entries()) {
        const statusDate = formatInTimeZone(
          new Date(Date.now() + (21 + index * 7) * 86_400_000),
          CLINIC_TIME_ZONE,
          "yyyy-MM-dd",
        );
        const patient = await database.patient.create({
          data: {
            fullName: `Booking status ${status}`,
            phone: `+977 98000${String(index).padStart(5, "0")}`,
          },
        });
        fixturePatientIds.push(patient.id);
        const startAt = localDateTimeToInstant(statusDate, "13:00");
        const appointment = await database.appointment.create({
          data: {
            referenceNumber: randomUUID().replaceAll("-", "").toUpperCase(),
            patientId: patient.id,
            serviceId: service.id,
            startAt,
            endAt: new Date(startAt.getTime() + 30 * 60_000),
            durationMinutes: 30,
            status,
          },
          select: { referenceNumber: true },
        });
        appointmentRefs.push(appointment.referenceNumber);

        const statusAvailability = await getAvailableBookingTimes(
          { calendarSystem: "BS", date: toBikramSambatDate(statusDate) },
          database,
        );
        const slotIsAvailable = statusAvailability.slots.some(
          ({ localTime }) => localTime === "13:00",
        );
        expect(
          slotIsAvailable,
          `availability for ${status} on ${statusDate}`,
        ).toBe(
          !blocking.has(status),
        );
      }

      const idempotencyKey = randomUUID();
      const idempotentPhone = `+977 98${String(
        10_000_000 + Math.floor(Math.random() * 90_000_000),
      )}`;
      const idempotentInput = {
        patient: {
          fullName: "Idempotent Booking Patient",
          phone: idempotentPhone,
          address: "Test-only patient address",
        },
        scanReason: "Test-only reason for visit",
        serviceId: service.id,
        calendarSystem: "AD" as const,
        date: bookingDate,
        time: "12:00",
      };
      const firstSubmission = await submitPublicBooking(
        idempotentInput,
        idempotencyKey,
      );
      appointmentRefs.push(firstSubmission.appointment.referenceNumber);
      expect(firstSubmission.replayed).toBe(false);
      expect(firstSubmission.appointment.status).toBe(AppointmentStatus.PENDING);

      const replay = await submitPublicBooking(
        idempotentInput,
        idempotencyKey,
      );
      expect(replay.replayed).toBe(true);
      expect(replay.appointment.referenceNumber).toBe(
        firstSubmission.appointment.referenceNumber,
      );
      await expect(
        submitPublicBooking(
          {
            ...idempotentInput,
            patient: { ...idempotentInput.patient, fullName: "Changed Name" },
          },
          idempotencyKey,
        ),
      ).rejects.toBeInstanceOf(BookingIdempotencyConflictError);
      await expect(
        submitPublicBooking(
          {
            ...idempotentInput,
            patient: {
              ...idempotentInput.patient,
              address: "Changed address",
            },
          },
          idempotencyKey,
        ),
      ).rejects.toBeInstanceOf(BookingIdempotencyConflictError);
      await expect(
        submitPublicBooking(
          { ...idempotentInput, scanReason: "Changed reason" },
          idempotencyKey,
        ),
      ).rejects.toBeInstanceOf(BookingIdempotencyConflictError);
      await expect(
        submitPublicBooking(idempotentInput, randomUUID()),
      ).rejects.toBeInstanceOf(AppointmentSlotUnavailableError);

      const samePhonePatients = await database.patient.count({
        where: { phone: idempotentInput.patient.phone },
      });
      expect(samePhonePatients).toBe(1);
      await new Promise((resolve) => setTimeout(resolve, 40));
      const persistedPending = await database.appointment.findUniqueOrThrow({
        where: { referenceNumber: firstSubmission.appointment.referenceNumber },
        select: { status: true },
      });
      expect(persistedPending.status).toBe(AppointmentStatus.PENDING);

      const concurrentAvailability = await getAvailableBookingTimes(
        { calendarSystem: "BS", date: bookingDateBs },
        database,
      );
      const concurrentSlot = concurrentAvailability.slots.find(
        ({ localTime }) => localTime !== "12:00",
      );
      expect(concurrentSlot).toBeDefined();
      if (!concurrentSlot) {
        throw new Error("No second test slot is available for concurrency verification.");
      }

      const concurrentInput = (fullName: string, phone: string) => ({
        patient: { fullName, phone, address: "Test-only address" },
        scanReason: "Test-only concurrency reason",
        serviceId: service.id,
        calendarSystem: "AD" as const,
        date: bookingDate,
        time: concurrentSlot.localTime,
      });
      const concurrentResults = await Promise.allSettled([
        submitPublicBooking(
          concurrentInput("Concurrent Patient One", "+977 9800000101"),
          randomUUID(),
        ),
        submitPublicBooking(
          concurrentInput("Concurrent Patient Two", "+977 9800000102"),
          randomUUID(),
        ),
      ]);
      const successes = concurrentResults.filter(
        (result) => result.status === "fulfilled",
      );
      for (const result of successes) {
        if (result.status === "fulfilled") {
          appointmentRefs.push(result.value.appointment.referenceNumber);
        }
      }
      const failures = concurrentResults.filter(
        (result) => result.status === "rejected",
      );
      expect(
        successes,
        concurrentResults
          .filter((result) => result.status === "rejected")
          .map((result) =>
            result.status === "rejected" && result.reason instanceof Error
              ? result.reason.name
              : "Unknown booking failure",
          )
          .join(", "),
      ).toHaveLength(1);
      expect(failures).toHaveLength(1);
      if (failures[0]?.status === "rejected") {
        expect(failures[0].reason).toBeInstanceOf(
          AppointmentSlotUnavailableError,
        );
      }
      const concurrentStartAt = localDateTimeToInstant(
        bookingDate,
        concurrentSlot.localTime,
      );
      const concurrentCount = await database.appointment.count({
        where: {
          serviceId: service.id,
          status: { in: [...blocking] },
          startAt: { lt: new Date(concurrentStartAt.getTime() + 30 * 60_000) },
          endAt: { gt: concurrentStartAt },
        },
      });
      expect(concurrentCount).toBe(1);

      await database.adminLoginRateLimit.deleteMany({
        where: { keyHash: rateLimitKey },
      });
      const rateLimitNow = new Date();
      for (let attempt = 0; attempt < 10; attempt += 1) {
        await rateLimitModule.consumePublicBookingRequest(
          "submission",
          rateLimitIp,
          rateLimitNow,
        );
      }
      await expect(
        rateLimitModule.consumePublicBookingRequest(
          "submission",
          rateLimitIp,
          rateLimitNow,
        ),
      ).rejects.toBeInstanceOf(
        rateLimitModule.PublicBookingRateLimitError,
      );
    } finally {
      await database.adminLoginRateLimit.deleteMany({
        where: { keyHash: rateLimitKey },
      });
      if (appointmentRefs.length > 0) {
        const relatedPatients = await database.appointment.findMany({
          where: { referenceNumber: { in: appointmentRefs } },
          select: { patientId: true },
        });
        await database.appointment.deleteMany({
          where: { referenceNumber: { in: appointmentRefs } },
        });
        fixturePatientIds.push(...relatedPatients.map(({ patientId }) => patientId));
      }
      if (fixturePatientIds.length > 0) {
        await database.patient.deleteMany({
          where: { id: { in: fixturePatientIds } },
        });
      }
      await database.blockedPeriod.deleteMany({
        where: { id: { in: blockedPeriodIds } },
      });
      if (serviceId) {
        await database.service.deleteMany({ where: { id: serviceId } });
      }
      if (durationServiceId) {
        await database.service.deleteMany({
          where: { id: durationServiceId },
        });
      }

      if (originalWorkingHours) {
        await database.workingHours.update({
          where: { id: originalWorkingHours.id },
          data: {
            dayOfWeek: originalWorkingHours.dayOfWeek,
            isOpen: originalWorkingHours.isOpen,
            openingTime: originalWorkingHours.openingTime,
            closingTime: originalWorkingHours.closingTime,
          },
        });
      } else {
        await database.workingHours.deleteMany({ where: { dayOfWeek } });
      }

      if (originalSettings) {
        await database.clinicSettings.update({
          where: { id: "clinic" },
          data: {
            defaultAppointmentDurationMinutes:
              originalSettings.defaultAppointmentDurationMinutes,
            minimumAdvanceMinutes: originalSettings.minimumAdvanceMinutes,
            maximumAdvanceDays: originalSettings.maximumAdvanceDays,
            bookingEnabled: originalSettings.bookingEnabled,
          },
        });
      } else {
        await database.clinicSettings.deleteMany({ where: { id: "clinic" } });
      }
    }
  });
});
