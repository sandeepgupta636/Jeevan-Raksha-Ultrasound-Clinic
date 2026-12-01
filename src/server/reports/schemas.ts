import { z } from "zod";

const DAY_IN_MILLISECONDS = 24 * 60 * 60 * 1000;
export const MAX_APPOINTMENT_REPORT_RANGE_DAYS = 366;

const reportDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((value) => {
    const [year, month, day] = value.split("-").map(Number);
    if (year < 1 || year > 9998) return false;
    const date = new Date(0);
    date.setUTCHours(0, 0, 0, 0);
    date.setUTCFullYear(year, month - 1, day);
    return (
      date.getUTCFullYear() === year &&
      date.getUTCMonth() === month - 1 &&
      date.getUTCDate() === day
    );
  }, "Enter a valid calendar date.");

function dateAsUtcMilliseconds(value: string): number {
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(0);
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCFullYear(year, month - 1, day);
  return date.getTime();
}

export const appointmentReportInputSchema = z
  .object({
    dateFrom: reportDateSchema,
    dateTo: reportDateSchema,
  })
  .strict()
  .superRefine(({ dateFrom, dateTo }, context) => {
    if (dateFrom > dateTo) {
      context.addIssue({
        code: "custom",
        path: ["dateTo"],
        message: "The end date must be on or after the start date.",
      });
      return;
    }

    const dayCount =
      (dateAsUtcMilliseconds(dateTo) -
        dateAsUtcMilliseconds(dateFrom)) /
        DAY_IN_MILLISECONDS +
      1;
    if (dayCount > MAX_APPOINTMENT_REPORT_RANGE_DAYS) {
      context.addIssue({
        code: "custom",
        path: ["dateTo"],
        message: `Choose a date range of ${MAX_APPOINTMENT_REPORT_RANGE_DAYS} days or fewer.`,
      });
    }
  });

export type AppointmentReportInput = z.infer<
  typeof appointmentReportInputSchema
>;
