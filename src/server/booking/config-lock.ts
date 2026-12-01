import "server-only";
import type { Prisma } from "@/generated/prisma/client";

export async function lockBookingConfiguration(
  transaction: Prisma.TransactionClient,
): Promise<void> {
  await transaction.$queryRaw<Array<{ locked: boolean }>>`
    SELECT pg_advisory_xact_lock(
      hashtextextended('clinic-booking-configuration', 0)
    ) IS NULL AS locked
  `;
}
