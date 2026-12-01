import { describe, expect, it } from "vitest";
import {
  appointmentReportInputSchema,
  MAX_APPOINTMENT_REPORT_RANGE_DAYS,
} from "../src/server/reports/schemas";

describe("appointment report date range", () => {
  it("accepts a bounded inclusive date range", () => {
    expect(
      appointmentReportInputSchema.safeParse({
        dateFrom: "2024-01-01",
        dateTo: "2024-12-31",
      }).success,
    ).toBe(true);
    expect(MAX_APPOINTMENT_REPORT_RANGE_DAYS).toBe(366);
  });

  it("rejects impossible dates, reversed ranges, and ranges over the limit", () => {
    expect(
      appointmentReportInputSchema.safeParse({
        dateFrom: "2024-02-30",
        dateTo: "2024-03-01",
      }).success,
    ).toBe(false);
    expect(
      appointmentReportInputSchema.safeParse({
        dateFrom: "2024-03-02",
        dateTo: "2024-03-01",
      }).success,
    ).toBe(false);
    expect(
      appointmentReportInputSchema.safeParse({
        dateFrom: "2024-01-01",
        dateTo: "2025-01-01",
      }).success,
    ).toBe(false);
  });
});
