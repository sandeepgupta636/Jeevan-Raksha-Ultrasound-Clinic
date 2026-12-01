import { z } from "zod";
import { paginationInputSchema } from "@/server/db/pagination";

const emailInputSchema = z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
  z.string().trim().email().max(320).optional(),
);

const patientSearchSchema = z.preprocess(
  (value) =>
    value === null ||
    (typeof value === "string" && value.trim() === "")
      ? undefined
      : value,
  z.string().trim().min(1).max(120).optional(),
);

export const patientInputSchema = z.object({
  fullName: z.string().trim().min(1).max(160),
  phone: z
    .string()
    .trim()
    .min(7)
    .max(32)
    .regex(/^\+?[0-9().\-\s]+$/)
    .refine((value) => (value.match(/\d/g)?.length ?? 0) >= 7, {
      message: "Enter at least seven digits for the phone number.",
    }),
  email: emailInputSchema,
});

export const patientAddressInputSchema = z.string().trim().min(1).max(500);

export const publicBookingPatientInputSchema = z
  .object({
    fullName: patientInputSchema.shape.fullName,
    phone: patientInputSchema.shape.phone,
    address: patientAddressInputSchema,
  })
  .strict();

export const patientListInputSchema = paginationInputSchema
  .extend({
    search: patientSearchSchema,
    cursor: z.string().trim().min(1).max(128).optional(),
    direction: z.enum(["next", "previous"]).default("next"),
  })
  .strict()
  .superRefine((input, context) => {
    if (input.direction === "previous" && !input.cursor) {
      context.addIssue({
        code: "custom",
        path: ["cursor"],
        message: "A pagination cursor is required for the previous page.",
      });
    }
  });

export const patientIdInputSchema = z.string().trim().min(1).max(128);

export const patientHistoryInputSchema = paginationInputSchema
  .extend({
    patientId: patientIdInputSchema,
    cursor: z.string().trim().min(1).max(128).optional(),
    direction: z.enum(["next", "previous"]).default("next"),
  })
  .strict()
  .superRefine((input, context) => {
    if (input.direction === "previous" && !input.cursor) {
      context.addIssue({
        code: "custom",
        path: ["cursor"],
        message: "A pagination cursor is required for the previous page.",
      });
    }
  });

export type PatientInput = z.infer<typeof patientInputSchema>;
export type PatientListInput = z.infer<typeof patientListInputSchema>;
export type PatientListFilters = Pick<PatientListInput, "search" | "limit">;
export type PatientHistoryInput = z.infer<typeof patientHistoryInputSchema>;
