import "dotenv/config";
import { createInterface } from "node:readline/promises";
import { prisma } from "../src/server/db/client";
import { getServerEnv } from "../src/lib/env";
import {
  createInitialAdmin,
  InitialAdminAlreadyExistsError,
} from "../src/server/auth/service";
import { initialAdminInputSchema } from "../src/server/auth/schemas";
import {
  AdminProvisioningConfirmationError,
  assertActualLocalAdminDatabase,
  assertLocalAdminProvisioningUrl,
  INITIAL_ADMIN_DATABASE,
  isAdminProvisioningConfirmationAccepted,
  UnsafeAdminProvisioningTargetError,
} from "../src/server/auth/provisioning-safety";

async function verifyDevelopmentDatabaseTarget(): Promise<string> {
  const { DATABASE_URL } = getServerEnv();
  if (!DATABASE_URL) throw new UnsafeAdminProvisioningTargetError();
  assertLocalAdminProvisioningUrl(DATABASE_URL);

  const [target] = await prisma.$queryRaw<
    Array<{ database: string; serverAddress: string | null }>
  >`
    SELECT
      current_database() AS database,
      inet_server_addr()::text AS "serverAddress"
  `;
  if (!target) throw new UnsafeAdminProvisioningTargetError();
  assertActualLocalAdminDatabase(target.database, target.serverAddress);
  return target.database;
}

async function confirmDevelopmentDatabaseTarget(
  databaseName: string,
): Promise<void> {
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    throw new AdminProvisioningConfirmationError();
  }

  const terminal = createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  let answer: string;
  try {
    answer = await terminal.question(
      `Type ${INITIAL_ADMIN_DATABASE} to confirm initial admin creation on ${databaseName}: `,
    );
  } finally {
    terminal.close();
  }

  if (!isAdminProvisioningConfirmationAccepted(answer, databaseName)) {
    throw new AdminProvisioningConfirmationError();
  }
}

async function main(): Promise<void> {
  const parsed = initialAdminInputSchema.safeParse({
    name: process.env.ADMIN_SETUP_NAME,
    email: process.env.ADMIN_SETUP_EMAIL,
    password: process.env.ADMIN_SETUP_PASSWORD,
  });
  if (!parsed.success) {
    throw new Error(
      "Set a valid ADMIN_SETUP_NAME, ADMIN_SETUP_EMAIL, and ADMIN_SETUP_PASSWORD (12-128 characters) before running setup.",
    );
  }

  const databaseName = await verifyDevelopmentDatabaseTarget();
  await confirmDevelopmentDatabaseTarget(databaseName);
  await createInitialAdmin(parsed.data);
  console.info("Initial doctor/admin account created.");
}

main()
  .catch((error: unknown) => {
    if (error instanceof InitialAdminAlreadyExistsError) {
      console.error(error.message);
    } else if (
      error instanceof UnsafeAdminProvisioningTargetError ||
      error instanceof AdminProvisioningConfirmationError
    ) {
      console.error(error.message);
    } else if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      typeof error.code === "string"
    ) {
      console.error(`Initial administrator setup failed (error code ${error.code}).`);
    } else if (error instanceof Error && error.message.startsWith("Set a valid")) {
      console.error(error.message);
    } else {
      console.error(
        "Initial administrator setup failed. Confirm database connectivity and migration status before retrying.",
      );
    }
    process.exitCode = 1;
  })
  .finally(async () => {
    delete process.env.ADMIN_SETUP_NAME;
    delete process.env.ADMIN_SETUP_EMAIL;
    delete process.env.ADMIN_SETUP_PASSWORD;
    await prisma.$disconnect();
  });
