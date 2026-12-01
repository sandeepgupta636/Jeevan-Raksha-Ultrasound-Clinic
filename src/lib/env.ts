import "server-only";
import { z } from "zod";

const optionalValue = <T extends z.ZodType>(schema: T) =>
  z.preprocess((value) => (value === "" ? undefined : value), schema.optional());

const postgresUrl = z
  .string()
  .url()
  .refine((value) => ["postgres:", "postgresql:"].includes(new URL(value).protocol), {
    message: "Must be a PostgreSQL connection URL",
  });

const serverEnvSchema = z.object({
  DATABASE_URL: optionalValue(postgresUrl),
  AUTH_SECRET: optionalValue(z.string().min(32)),
  NEXT_PUBLIC_APP_URL: optionalValue(z.string().url()),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

export class AuthConfigurationError extends Error {
  constructor() {
    super(
      "AUTH_SECRET must be configured with a random value of at least 32 characters.",
    );
    this.name = "AuthConfigurationError";
  }
}

export function getServerEnv(): ServerEnv {
  const result = serverEnvSchema.safeParse({
    DATABASE_URL: process.env.DATABASE_URL,
    AUTH_SECRET: process.env.AUTH_SECRET,
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
  });

  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid environment configuration: ${details}`);
  }

  return result.data;
}

export function getAuthSecret(): string {
  const result = z
    .string()
    .min(32)
    .refine(
      (value) => !/(replace|change-me|example|placeholder)/i.test(value),
    )
    .safeParse(process.env.AUTH_SECRET);
  if (!result.success) {
    throw new AuthConfigurationError();
  }

  return result.data;
}
