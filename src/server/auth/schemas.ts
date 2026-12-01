import { z } from "zod";

const emailSchema = z
  .string()
  .trim()
  .email()
  .max(320)
  .transform((value) => value.toLowerCase());

export const adminLoginInputSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(128),
});

export const initialAdminInputSchema = z.object({
  name: z.string().trim().min(1).max(160),
  email: emailSchema,
  password: z.string().min(12).max(128),
});

export const changeAdminPasswordInputSchema = z
  .object({
    currentPassword: z.string().min(1).max(128),
    newPassword: z.string().min(12).max(128),
    confirmPassword: z.string().min(12).max(128),
  })
  .refine((value) => value.newPassword === value.confirmPassword, {
    message: "New passwords do not match.",
    path: ["confirmPassword"],
  })
  .refine((value) => value.newPassword !== value.currentPassword, {
    message: "Choose a password different from the current password.",
    path: ["newPassword"],
  });

export type AdminLoginInput = z.infer<typeof adminLoginInputSchema>;
export type InitialAdminInput = z.infer<typeof initialAdminInputSchema>;
export type ChangeAdminPasswordInput = z.infer<
  typeof changeAdminPasswordInputSchema
>;
