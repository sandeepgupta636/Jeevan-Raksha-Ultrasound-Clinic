import "server-only";
import { createHmac } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import { getAuthSecret } from "@/lib/env";
import { prisma } from "@/server/db/client";

const WINDOW_MILLISECONDS = 15 * 60_000;
const BLOCK_MILLISECONDS = 15 * 60_000;
const RETENTION_MILLISECONDS = 24 * 60 * 60_000;

const limits = {
  services: 120,
  availability: 120,
  submission: 10,
} as const;

export type PublicBookingRateLimitScope = keyof typeof limits;

export class PublicBookingRateLimitError extends Error {
  constructor() {
    super("Too many booking requests. Please try again later.");
    this.name = "PublicBookingRateLimitError";
  }
}

function createRateLimitKey(scope: PublicBookingRateLimitScope, ipAddress: string) {
  return createHmac("sha256", getAuthSecret())
    .update(`public-booking:${scope}:${ipAddress}`)
    .digest("hex");
}

async function lockKey(
  transaction: Prisma.TransactionClient,
  keyHash: string,
): Promise<void> {
  await transaction.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${keyHash}, 0)) IS NULL AS locked`;
}

export async function consumePublicBookingRequest(
  scope: PublicBookingRateLimitScope,
  ipAddress: string,
  now: Date = new Date(),
): Promise<void> {
  const keyHash = createRateLimitKey(scope, ipAddress);
  const activeWindow = new Date(now.getTime() - WINDOW_MILLISECONDS);
  const blockExpiry = new Date(now.getTime() + BLOCK_MILLISECONDS);

  const allowed = await prisma.$transaction(async (transaction) => {
    await lockKey(transaction, keyHash);
    const record = await transaction.adminLoginRateLimit.findUnique({
      where: { keyHash },
    });

    if (record?.blockedUntil && record.blockedUntil > now) return false;

    if (!record || record.windowStartedAt <= activeWindow) {
      await transaction.adminLoginRateLimit.upsert({
        where: { keyHash },
        create: {
          keyHash,
          failedAttempts: 1,
          windowStartedAt: now,
          updatedAt: now,
        },
        update: {
          failedAttempts: 1,
          windowStartedAt: now,
          blockedUntil: null,
          updatedAt: now,
        },
      });
    } else if (record.failedAttempts >= limits[scope]) {
      await transaction.adminLoginRateLimit.update({
        where: { keyHash },
        data: { blockedUntil: blockExpiry, updatedAt: now },
      });
      return false;
    } else {
      const failedAttempts = record.failedAttempts + 1;
      await transaction.adminLoginRateLimit.update({
        where: { keyHash },
        data: {
          failedAttempts,
          blockedUntil:
            failedAttempts === limits[scope] ? blockExpiry : null,
          updatedAt: now,
        },
      });
    }

    await transaction.adminLoginRateLimit.deleteMany({
      where: {
        updatedAt: { lt: new Date(now.getTime() - RETENTION_MILLISECONDS) },
      },
    });
    return true;
  });

  if (!allowed) throw new PublicBookingRateLimitError();
}

export function getPublicBookingRateLimitKey(
  scope: PublicBookingRateLimitScope,
  ipAddress: string,
): string {
  return createRateLimitKey(scope, ipAddress);
}
