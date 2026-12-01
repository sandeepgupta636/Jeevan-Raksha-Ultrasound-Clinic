import { z } from "zod";
import { publicBookingPatientInputSchema } from "@/server/patients/schemas";

const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const calendarSystemSchema = z.literal("BS");
export const bookingScanReasonSchema = z.string().trim().min(1).max(2000);

export const bookingAvailabilityQuerySchema = z
  .object({
    calendarSystem: calendarSystemSchema,
    date: dateSchema,
  })
  .strict();

export const publicBookingInputSchema = z
  .object({
    patient: publicBookingPatientInputSchema,
    scanReason: bookingScanReasonSchema,
    calendarSystem: calendarSystemSchema,
    date: dateSchema,
    time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  })
  .strict();

export const bookingIdempotencyKeySchema = z.string().uuid();

export type BookingAvailabilityQuery = z.infer<
  typeof bookingAvailabilityQuerySchema
>;
export type PublicBookingInput = z.infer<typeof publicBookingInputSchema>;
