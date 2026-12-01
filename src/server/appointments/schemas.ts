import { z } from "zod";
import { APPOINTMENT_STATUSES } from "@/lib/appointments/status";
import {
  patientAddressInputSchema,
  patientInputSchema,
} from "@/server/patients/schemas";

const optionalNoteSchema = z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
  z.string().trim().max(2000).optional(),
);

const appointmentInstantSchema = z.union([
  z.date(),
  z.iso.datetime({ offset: true }).transform((value) => new Date(value)),
]);

export const pendingAppointmentInputSchema = z.object({
  patient: patientInputSchema.extend({
    address: patientAddressInputSchema.optional(),
  }),
  startAt: appointmentInstantSchema,
  serviceId: z.string().trim().min(1).optional(),
  patientNote: optionalNoteSchema,
}).strict();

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

const optionalSearchSchema = z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
  z.string().trim().max(120).optional(),
);

export const appointmentListInputSchema = z
  .object({
    search: optionalSearchSchema,
    status: z.enum(APPOINTMENT_STATUSES).optional(),
    dateFrom: calendarDateSchema.optional(),
    dateTo: calendarDateSchema.optional(),
    cursor: z.string().trim().min(1).max(128).optional(),
    direction: z.enum(["next", "previous"]).default("next"),
  })
  .strict()
  .superRefine((input, context) => {
    if (
      input.dateFrom &&
      input.dateTo &&
      input.dateFrom > input.dateTo
    ) {
      context.addIssue({
        code: "custom",
        path: ["dateTo"],
        message: "The end date must be on or after the start date.",
      });
    }

    if (input.direction === "previous" && !input.cursor) {
      context.addIssue({
        code: "custom",
        path: ["cursor"],
        message: "A pagination cursor is required for the previous page.",
      });
    }
  });

export const appointmentStatusActionInputSchema = z
  .object({
    appointmentId: z.string().trim().min(1).max(128),
    expectedStatus: z.enum(APPOINTMENT_STATUSES),
    targetStatus: z.enum(APPOINTMENT_STATUSES),
  })
  .strict();

export type PendingAppointmentInput = z.infer<typeof pendingAppointmentInputSchema>;
export type AppointmentListInput = z.infer<typeof appointmentListInputSchema>;
