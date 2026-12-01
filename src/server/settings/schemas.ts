import { z } from "zod";

const postgresIntegerSchema = z.number().int().min(0).max(2_147_483_647);
const localTimeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const formIntegerSchema = (minimum: number) =>
  z.preprocess(
    (value) => (typeof value === "string" && value.trim() !== "" ? Number(value) : value),
    postgresIntegerSchema.min(minimum),
  );
const optionalDurationSchema = z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? null : value),
  z.union([formIntegerSchema(1), z.null()]),
);
const calendarDateSchema = z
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

export const serviceInputSchema = z
  .object({
    name: z.string().trim().min(1).max(160),
    description: z.string().trim().max(5000),
    durationMinutes: optionalDurationSchema,
    displayOrder: formIntegerSchema(0),
    isActive: z.boolean(),
  })
  .strict();

export const serviceIdSchema = z.string().trim().min(1).max(128);

export const blockedPeriodInputSchema = z
  .object({
    startDate: calendarDateSchema,
    startTime: localTimeSchema,
    endDate: calendarDateSchema,
    endTime: localTimeSchema,
    reason: z.preprocess(
      (value) =>
        typeof value === "string" && value.trim() === "" ? undefined : value,
      z.string().trim().max(240).optional(),
    ),
  })
  .strict();

export const blockedPeriodIdSchema = z.string().trim().min(1).max(128);

export const clinicSettingsInputSchema = z
  .object({
    timezone: z.literal("Asia/Kathmandu"),
    defaultAppointmentDurationMinutes: postgresIntegerSchema.min(1),
    minimumAdvanceMinutes: postgresIntegerSchema.nullable().optional(),
    maximumAdvanceDays: postgresIntegerSchema.min(1).nullable().optional(),
    calendarDisplayPreference: z.enum(["AD", "BS"]),
    bookingEnabled: z.boolean(),
  })
  .strict()
  .superRefine((settings, context) => {
    if (
      settings.minimumAdvanceMinutes != null &&
      settings.maximumAdvanceDays != null &&
      settings.minimumAdvanceMinutes > settings.maximumAdvanceDays * 1440
    ) {
      context.addIssue({
        code: "custom",
        path: ["maximumAdvanceDays"],
        message: "Maximum booking horizon must not be shorter than the minimum advance period.",
      });
    }
  });

const workingDaySchema = z.number().int().min(0).max(6);

export const workingHoursInputSchema = z.discriminatedUnion("isOpen", [
  z
    .object({
      dayOfWeek: workingDaySchema,
      isOpen: z.literal(true),
      openingTime: localTimeSchema,
      closingTime: localTimeSchema,
    })
    .strict()
    .refine((hours) => hours.openingTime < hours.closingTime, {
      path: ["closingTime"],
      message: "Closing time must be later than opening time.",
    }),
  z
    .object({
      dayOfWeek: workingDaySchema,
      isOpen: z.literal(false),
    })
    .strict(),
]);

export const workingHoursWeekSchema = z
  .array(workingHoursInputSchema)
  .length(7)
  .superRefine((days, context) => {
    const dayNumbers = days.map((day) => day.dayOfWeek);
    if (new Set(dayNumbers).size !== 7) {
      context.addIssue({
        code: "custom",
        message: "Each weekday must be configured exactly once.",
      });
    }
  });
