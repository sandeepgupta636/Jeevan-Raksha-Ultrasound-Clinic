import { describe, expect, it } from "vitest";
import { formatInTimeZone } from "date-fns-tz";
import { CLINIC_TIME_ZONE } from "../src/lib/timezone";
import {
  getAdminCalendarDateRange,
  getClinicCalendarInstantRange,
} from "../src/lib/calendar/date-range";
import { adminCalendarQuerySchema } from "../src/server/appointments/calendar-schemas";

describe("admin calendar date ranges", () => {
  it("uses a six-week Sunday-first grid for month view", () => {
    expect(
      getAdminCalendarDateRange({ date: "2026-02-20", view: "month" }),
    ).toEqual({
      rangeStart: "2026-02-01",
      rangeEnd: "2026-03-15",
    });
  });

  it("uses Sunday-through-Saturday weeks and a single clinic date for day view", () => {
    expect(
      getAdminCalendarDateRange({ date: "2031-02-04", view: "week" }),
    ).toEqual({
      rangeStart: "2031-02-02",
      rangeEnd: "2031-02-09",
    });
    expect(
      getAdminCalendarDateRange({ date: "2026-04-14", view: "day" }),
    ).toEqual({
      rangeStart: "2026-04-14",
      rangeEnd: "2026-04-15",
    });
  });

  it("converts clinic-local midnight boundaries to correct instants", () => {
    const range = getClinicCalendarInstantRange({
      rangeStart: "2026-04-14",
      rangeEnd: "2026-04-15",
    });

    expect(range.rangeStartAt.toISOString()).toBe("2026-04-13T18:15:00.000Z");
    expect(range.rangeEndAt.toISOString()).toBe("2026-04-14T18:15:00.000Z");
    expect(
      formatInTimeZone(range.rangeStartAt, CLINIC_TIME_ZONE, "yyyy-MM-dd HH:mm"),
    ).toBe("2026-04-14 00:00");
  });

  it("validates real Gregorian dates and supported view names", () => {
    expect(
      adminCalendarQuerySchema.safeParse({
        date: "2024-02-29",
        view: "day",
      }).success,
    ).toBe(true);
    expect(
      adminCalendarQuerySchema.safeParse({
        date: "2026-02-29",
        view: "day",
      }).success,
    ).toBe(false);
    expect(
      adminCalendarQuerySchema.safeParse({
        date: "2026-04-14",
        view: "agenda",
      }).success,
    ).toBe(false);
  });
});
