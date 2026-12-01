import { describe, expect, it } from "vitest";
import {
  CalendarDateError,
  toBikramSambatDate,
  toGregorianDate,
} from "../src/lib/calendar/bs-ad";
import {
  calculateAvailableSlots,
  calculateSlotPreview,
  getAvailableBookingTimes,
  localDateTimeToInstant,
} from "../src/server/booking/availability";
import {
  bookingAvailabilityQuerySchema,
  publicBookingInputSchema,
} from "../src/server/booking/schemas";

describe("Bikram Sambat and Gregorian conversion", () => {
  it("converts a known date in both directions", () => {
    expect(toBikramSambatDate("2026-04-14")).toBe("2083-01-01");
    expect(toGregorianDate("2083-01-01", "BS")).toBe("2026-04-14");
    expect(toGregorianDate("2026-04-14", "AD")).toBe("2026-04-14");
  });

  it("converts the library's supported boundaries and rejects out-of-range dates", () => {
    expect(toGregorianDate("2000-01-01", "BS")).toBe("1943-04-14");
    expect(toGregorianDate("2090-12-30", "BS")).toBe("2034-04-13");
    expect(toGregorianDate("1943-04-14", "AD")).toBe("1943-04-14");
    expect(toGregorianDate("2034-04-13", "AD")).toBe("2034-04-13");
    expect(() => toGregorianDate("1999-12-30", "BS")).toThrow(
      CalendarDateError,
    );
    expect(() => toGregorianDate("2091-01-01", "BS")).toThrow(
      CalendarDateError,
    );
    expect(() => toGregorianDate("1943-04-13", "AD")).toThrow(
      CalendarDateError,
    );
    expect(() => toGregorianDate("2034-04-14", "AD")).toThrow(
      CalendarDateError,
    );
    expect(() => toBikramSambatDate("2034-04-14")).toThrow(
      CalendarDateError,
    );
  });

  it("rejects normalized and invalid calendar dates", () => {
    expect(() => toGregorianDate("2026-02-30", "AD")).toThrow(
      CalendarDateError,
    );
    expect(() => toGregorianDate("2083-02-32", "BS")).toThrow(
      CalendarDateError,
    );
  });
});

describe("booking availability calendar range", () => {
  it("rejects unsupported BS and AD dates before querying availability", async () => {
    await expect(
      getAvailableBookingTimes({
        calendarSystem: "BS",
        date: "2091-01-01",
      }),
    ).rejects.toBeInstanceOf(CalendarDateError);
    await expect(
      getAvailableBookingTimes({
        calendarSystem: "BS",
        date: "2034-04-14",
      }),
    ).rejects.toBeInstanceOf(CalendarDateError);
  });
});

describe("booking availability calculations", () => {
  it("classifies generated slots as available, reserved, or blocked", () => {
    const date = "2030-01-01";
    const slots = calculateSlotPreview({
      date,
      openingTime: "09:00",
      closingTime: "10:30",
      durationMinutes: 30,
      now: localDateTimeToInstant(date, "08:00"),
      minimumAdvanceMinutes: null,
      maximumAdvanceDays: null,
      blockedPeriods: [{
        startAt: localDateTimeToInstant(date, "09:30"),
        endAt: localDateTimeToInstant(date, "10:00"),
      }],
      appointments: [{
        startAt: localDateTimeToInstant(date, "10:00"),
        endAt: localDateTimeToInstant(date, "10:30"),
      }],
    });

    expect(slots.map(({ state }) => state)).toEqual([
      "available",
      "blocked",
      "reserved",
    ]);
  });

  it("uses configured duration, Kathmandu wall time, blocks, and active reservations", () => {
    const date = "2030-01-01";
    const slots = calculateAvailableSlots({
      date,
      openingTime: "09:00",
      closingTime: "11:00",
      durationMinutes: 23,
      now: localDateTimeToInstant(date, "08:00"),
      minimumAdvanceMinutes: null,
      maximumAdvanceDays: null,
      blockedPeriods: [
        {
          startAt: localDateTimeToInstant(date, "09:23"),
          endAt: localDateTimeToInstant(date, "09:46"),
        },
      ],
      appointments: [
        {
          startAt: localDateTimeToInstant(date, "10:32"),
          endAt: localDateTimeToInstant(date, "10:55"),
        },
      ],
    });

    expect(slots.map(({ localTime }) => localTime)).toEqual([
      "09:00",
      "09:46",
      "10:09",
    ]);
    expect(slots[0]?.startAt).toBe(
      localDateTimeToInstant(date, "09:00").toISOString(),
    );
    expect(slots[0]?.endAt).toBe(
      localDateTimeToInstant(date, "09:23").toISOString(),
    );
  });

  it("allows half-open adjacency and applies advance-time settings", () => {
    const date = "2030-01-01";
    const slots = calculateAvailableSlots({
      date,
      openingTime: "09:00",
      closingTime: "11:00",
      durationMinutes: 30,
      now: localDateTimeToInstant(date, "08:30"),
      minimumAdvanceMinutes: 30,
      maximumAdvanceDays: 1,
      blockedPeriods: [],
      appointments: [
        {
          startAt: localDateTimeToInstant(date, "08:30"),
          endAt: localDateTimeToInstant(date, "09:00"),
        },
      ],
    });

    expect(slots.map(({ localTime }) => localTime)).toEqual([
      "09:00",
      "09:30",
      "10:00",
      "10:30",
    ]);
  });

  it("validates public booking and availability inputs", () => {
    expect(
      bookingAvailabilityQuerySchema.safeParse({
        calendarSystem: "BS",
        date: "2083-01-01",
      }).success,
    ).toBe(true);

    expect(
      publicBookingInputSchema.safeParse({
        patient: {
          fullName: "Patient One",
          phone: "+977 9812345678",
          address: "Kathmandu",
        },
        scanReason: "Ultrasound requested",
        calendarSystem: "BS",
        date: "2083-01-01",
        time: "09:30",
        status: "CONFIRMED",
      }).success,
    ).toBe(false);
    expect(
      publicBookingInputSchema.safeParse({
        patient: {
          fullName: "Patient One",
          phone: "clinic",
          address: "Kathmandu",
        },
        scanReason: "Ultrasound requested",
        calendarSystem: "BS",
        date: "2083-01-01",
        time: "09:30",
      }).success,
    ).toBe(false);
    expect(
      publicBookingInputSchema.safeParse({
        patient: {
          fullName: "Patient One",
          phone: "+977 9812345678",
          address: "Kathmandu",
          email: "patient@example.invalid",
        },
        scanReason: "Ultrasound requested",
        calendarSystem: "BS",
        date: "2083-01-01",
        time: "09:30",
      }).success,
    ).toBe(false);
  });
});
