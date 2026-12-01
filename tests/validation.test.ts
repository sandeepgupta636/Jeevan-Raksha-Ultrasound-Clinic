import { describe, expect, it } from "vitest";
import { pendingAppointmentInputSchema } from "../src/server/appointments/schemas";
import { paginationInputSchema } from "../src/server/db/pagination";
import {
  patientHistoryInputSchema,
  patientInputSchema,
  patientListInputSchema,
} from "../src/server/patients/schemas";
import { publicBookingInputSchema } from "../src/server/booking/schemas";
import {
  blockedPeriodInputSchema,
  clinicSettingsInputSchema,
  serviceInputSchema,
  workingHoursInputSchema,
  workingHoursWeekSchema,
} from "../src/server/settings/schemas";
import {
  adminLoginInputSchema,
  changeAdminPasswordInputSchema,
  initialAdminInputSchema,
} from "../src/server/auth/schemas";
import {
  AuthConfigurationError,
  getAuthSecret,
} from "../src/lib/env";

describe("database input validation", () => {
  it("allows patients to share a searchable phone number", () => {
    const input = {
      fullName: "  Patient One  ",
      phone: "+977 9812345678",
      email: "",
    };

    expect(patientInputSchema.parse(input)).toEqual({
      fullName: "Patient One",
      phone: "+977 9812345678",
      email: undefined,
    });
    expect(
      patientInputSchema.parse({
        fullName: "Patient Two",
        phone: "+977 9712345678",
        email: "",
      }).phone,
    ).toBe("+977 9712345678");
  });

  it("rejects malformed patient contact data", () => {
    expect(
      patientInputSchema.safeParse({
        fullName: "",
        phone: "clinic",
        email: "not-an-email",
      }).success,
    ).toBe(false);
  });

  it("normalizes and bounds patient search and bidirectional pagination inputs", () => {
    expect(
      patientListInputSchema.parse({
        search: "  patient@example.invalid ",
        limit: "50",
      }),
    ).toEqual({
      search: "patient@example.invalid",
      limit: 50,
      cursor: undefined,
      direction: "next",
    });
    expect(patientListInputSchema.parse({ search: " " }).search).toBeUndefined();
    expect(
      patientListInputSchema.safeParse({
        search: "x".repeat(121),
      }).success,
    ).toBe(false);
    expect(
      patientListInputSchema.safeParse({ direction: "previous" }).success,
    ).toBe(false);
    expect(
      patientListInputSchema.safeParse({
        direction: "previous",
        cursor: "patient-id",
      }).success,
    ).toBe(true);
  });

  it("validates patient-scoped history pagination", () => {
    expect(
      patientHistoryInputSchema.parse({ patientId: "patient-id" }),
    ).toEqual({
      patientId: "patient-id",
      limit: 25,
      cursor: undefined,
      direction: "next",
    });
    expect(
      patientHistoryInputSchema.safeParse({
        patientId: "patient-id",
        limit: 101,
      }).success,
    ).toBe(false);
    expect(
      patientHistoryInputSchema.safeParse({
        patientId: "patient-id",
        direction: "previous",
      }).success,
    ).toBe(false);
    expect(
      patientHistoryInputSchema.safeParse({
        patientId: "patient-id",
        cursor: "appointment-id",
        direction: "previous",
      }).success,
    ).toBe(true);
    expect(
      patientHistoryInputSchema.safeParse({ patientId: "" }).success,
    ).toBe(false);
  });

  it("limits cursor pagination to a bounded page size", () => {
    expect(paginationInputSchema.parse({ limit: "50" }).limit).toBe(50);
    expect(paginationInputSchema.safeParse({ limit: 101 }).success).toBe(false);
  });

  it("rejects a client-provided appointment status", () => {
    const result = pendingAppointmentInputSchema.safeParse({
      patient: { fullName: "Patient One", phone: "+977 9812345678" },
      startAt: new Date("2030-01-01T04:15:00.000Z"),
      status: "CONFIRMED",
    });
    expect(result.success).toBe(false);
  });

  it("requires public booking address and scan reason without requiring email", () => {
    const base = {
      calendarSystem: "BS",
      date: "2083-01-01",
      time: "09:00",
    };

    expect(
      publicBookingInputSchema.safeParse({
        ...base,
        patient: {
          fullName: "Patient One",
          phone: "+977 9812345678",
          address: "Kathmandu",
        },
        scanReason: "Ultrasound requested",
      }).success,
    ).toBe(true);
    expect(
      publicBookingInputSchema.safeParse({
        ...base,
        patient: { fullName: "Patient One", phone: "+977 9812345678" },
        scanReason: "Ultrasound requested",
      }).success,
    ).toBe(false);
    expect(
      publicBookingInputSchema.safeParse({
        ...base,
        patient: {
          fullName: "Patient One",
          phone: "+977 9812345678",
          address: "Kathmandu",
        },
        scanReason: " ".repeat(1),
      }).success,
    ).toBe(false);
  });

  it("requires appointment date-time strings to include an explicit timezone", () => {
    const base = {
      patient: { fullName: "Patient One", phone: "+977 9812345678" },
    };

    expect(
      pendingAppointmentInputSchema.safeParse({
        ...base,
        startAt: "2030-01-01T04:15:00",
      }).success,
    ).toBe(false);
    expect(
      pendingAppointmentInputSchema.safeParse({
        ...base,
        startAt: "2030-01-01T04:15:00+05:45",
      }).success,
    ).toBe(true);
  });

  it("validates fixed clinic timezone and booking-window settings", () => {
    const settings = {
      timezone: "Asia/Kathmandu",
      defaultAppointmentDurationMinutes: 25,
      minimumAdvanceMinutes: 60,
      maximumAdvanceDays: 1,
      calendarDisplayPreference: "BS",
      bookingEnabled: false,
    };

    expect(clinicSettingsInputSchema.safeParse(settings).success).toBe(true);
    expect(
      clinicSettingsInputSchema.safeParse({
        ...settings,
        timezone: "UTC",
        maximumAdvanceDays: 0,
      }).success,
    ).toBe(false);
  });

  it("requires valid local wall-time bounds only on open weekdays", () => {
    expect(
      workingHoursInputSchema.safeParse({
        dayOfWeek: 1,
        isOpen: true,
        openingTime: "08:00",
        closingTime: "17:00",
      }).success,
    ).toBe(true);
    expect(
      workingHoursInputSchema.safeParse({
        dayOfWeek: 1,
        isOpen: true,
        openingTime: "17:00",
        closingTime: "08:00",
      }).success,
    ).toBe(false);
    expect(
      workingHoursInputSchema.safeParse({ dayOfWeek: 1, isOpen: false }).success,
    ).toBe(true);
  });

  it("validates service duration overrides and inherited clinic defaults", () => {
    const baseService = {
      name: "Ultrasound",
      description: "Verified service description",
      displayOrder: "0",
      isActive: true,
    };

    expect(
      serviceInputSchema.parse({
        ...baseService,
        durationMinutes: "25",
      }).durationMinutes,
    ).toBe(25);
    expect(
      serviceInputSchema.parse({
        ...baseService,
        durationMinutes: "",
      }).durationMinutes,
    ).toBeNull();
    expect(
      serviceInputSchema.safeParse({
        ...baseService,
        durationMinutes: "0",
      }).success,
    ).toBe(false);
  });

  it("requires one valid schedule entry per weekday", () => {
    const week = Array.from({ length: 7 }, (_, dayOfWeek) => ({
      dayOfWeek,
      isOpen: false as const,
    }));
    expect(workingHoursWeekSchema.safeParse(week).success).toBe(true);
    expect(
      workingHoursWeekSchema.safeParse([
        ...week.slice(0, 6),
        { dayOfWeek: 5, isOpen: false },
      ]).success,
    ).toBe(false);
  });

  it("validates clinic-local blocked period dates and wall times", () => {
    expect(
      blockedPeriodInputSchema.safeParse({
        startDate: "2031-02-03",
        startTime: "08:00",
        endDate: "2031-02-03",
        endTime: "09:00",
        reason: "Internal closure",
      }).success,
    ).toBe(true);
    expect(
      blockedPeriodInputSchema.safeParse({
        startDate: "2031-02-30",
        startTime: "08:00",
        endDate: "2031-02-03",
        endTime: "09:00",
      }).success,
    ).toBe(false);
  });

  it("normalizes the sole admin login email and rejects malformed credentials", () => {
    expect(
      adminLoginInputSchema.parse({
        email: "  DOCTOR@EXAMPLE.INVALID ",
        password: "admin-password",
      }),
    ).toEqual({
      email: "doctor@example.invalid",
      password: "admin-password",
    });
    expect(
      adminLoginInputSchema.safeParse({
        email: "not-an-email",
        password: "",
      }).success,
    ).toBe(false);
  });

  it("requires a long initial administrator password and matching password changes", () => {
    expect(
      initialAdminInputSchema.safeParse({
        name: "Clinic Admin",
        email: "admin@example.invalid",
        password: "short",
      }).success,
    ).toBe(false);
    expect(
      changeAdminPasswordInputSchema.safeParse({
        currentPassword: "old-password",
        newPassword: "new-password-123",
        confirmPassword: "different-password",
      }).success,
    ).toBe(false);
  });

  it("rejects the committed auth-secret placeholder at runtime", () => {
    const originalSecret = process.env.AUTH_SECRET;
    try {
      process.env.AUTH_SECRET =
        "replace-this-with-a-random-secret-at-least-32-characters";
      expect(() => getAuthSecret()).toThrow(AuthConfigurationError);
      process.env.AUTH_SECRET = "random-test-key-12345678901234567890";
      expect(getAuthSecret()).toBe(process.env.AUTH_SECRET);
    } finally {
      if (originalSecret === undefined) {
        delete process.env.AUTH_SECRET;
      } else {
        process.env.AUTH_SECRET = originalSecret;
      }
    }
  });
});
