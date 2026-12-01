import { describe, expect, it } from "vitest";
import { AppointmentStatus } from "../src/generated/prisma/client";
import { formatInTimeZone } from "date-fns-tz";
import { CLINIC_TIME_ZONE } from "../src/lib/timezone";
import { appointmentListInputSchema } from "../src/server/appointments/schemas";
import {
  APPOINTMENT_STATUS_TRANSITIONS,
  getAllowedAppointmentTransitions,
  isAppointmentTransitionAllowed,
  isNoShowEligible,
} from "../src/server/appointments/transitions";

describe("admin appointment status transitions", () => {
  it("uses only the approved transition matrix and leaves terminal statuses closed", () => {
    expect(APPOINTMENT_STATUS_TRANSITIONS).toEqual({
      [AppointmentStatus.PENDING]: [
        AppointmentStatus.CONFIRMED,
        AppointmentStatus.REJECTED,
        AppointmentStatus.CANCELLED,
      ],
      [AppointmentStatus.CONFIRMED]: [
        AppointmentStatus.CHECKED_IN,
        AppointmentStatus.CANCELLED,
        AppointmentStatus.NO_SHOW,
      ],
      [AppointmentStatus.CHECKED_IN]: [AppointmentStatus.COMPLETED],
      [AppointmentStatus.COMPLETED]: [],
      [AppointmentStatus.CANCELLED]: [],
      [AppointmentStatus.REJECTED]: [],
      [AppointmentStatus.NO_SHOW]: [],
    });

    expect(
      isAppointmentTransitionAllowed(
        AppointmentStatus.REJECTED,
        AppointmentStatus.CONFIRMED,
      ),
    ).toBe(false);
    expect(
      isAppointmentTransitionAllowed(
        AppointmentStatus.CHECKED_IN,
        AppointmentStatus.NO_SHOW,
      ),
    ).toBe(false);
  });

  it("allows manual no-show only at or after 15 minutes from the scheduled instant", () => {
    const startAt = new Date("2031-02-03T03:15:00.000Z");
    const beforeThreshold = new Date(startAt.getTime() + 15 * 60_000 - 1);
    const threshold = new Date(startAt.getTime() + 15 * 60_000);

    expect(
      formatInTimeZone(startAt, CLINIC_TIME_ZONE, "yyyy-MM-dd HH:mm"),
    ).toBe("2031-02-03 09:00");
    expect(
      isNoShowEligible(
        AppointmentStatus.CONFIRMED,
        startAt,
        beforeThreshold,
      ),
    ).toBe(false);
    expect(
      isNoShowEligible(AppointmentStatus.CONFIRMED, startAt, threshold),
    ).toBe(true);
    expect(
      getAllowedAppointmentTransitions(
        AppointmentStatus.CONFIRMED,
        startAt,
        beforeThreshold,
      ),
    ).not.toContain(AppointmentStatus.NO_SHOW);
    expect(
      getAllowedAppointmentTransitions(
        AppointmentStatus.CONFIRMED,
        startAt,
        threshold,
      ),
    ).toContain(AppointmentStatus.NO_SHOW);
    expect(
      isNoShowEligible(AppointmentStatus.CHECKED_IN, startAt, threshold),
    ).toBe(false);
  });
});

describe("admin appointment list filters", () => {
  it("normalizes empty search and accepts valid status and clinic-local date filters", () => {
    expect(
      appointmentListInputSchema.parse({
        search: " ",
        status: AppointmentStatus.PENDING,
        dateFrom: "2031-02-03",
        dateTo: "2031-02-04",
      }),
    ).toEqual({
      search: undefined,
      status: AppointmentStatus.PENDING,
      dateFrom: "2031-02-03",
      dateTo: "2031-02-04",
      direction: "next",
    });
  });

  it("rejects impossible dates, reversed ranges, and previous pages without a cursor", () => {
    expect(
      appointmentListInputSchema.safeParse({ dateFrom: "2031-02-30" }).success,
    ).toBe(false);
    expect(
      appointmentListInputSchema.safeParse({
        dateFrom: "2031-02-04",
        dateTo: "2031-02-03",
      }).success,
    ).toBe(false);
    expect(
      appointmentListInputSchema.safeParse({ direction: "previous" }).success,
    ).toBe(false);
  });
});
