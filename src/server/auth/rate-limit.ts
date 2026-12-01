import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { getAuthSecret } from "@/lib/env";
import { createHmac } from "node:crypto";
import { prisma } from "@/server/db/client";

const MAX_ATTEMPTS = 5;
const WINDOW_MILLISECONDS = 15 * 60_000;
const BLOCK_MILLISECONDS = 15 * 60_000;
const RETENTION_MILLISECONDS = 24 * 60 * 60_000;

export function createLoginRateLimitKeys(email: string, ipAddress: string) {
  const secret = getAuthSecret();
  const hash = (namespace: string, value: string) =>
    createHmac("sha256", secret).update(`${namespace}:${value}`).digest("hex");

  return [
    hash("account", email.toLowerCase()),
    hash("ip", ipAddress),
  ].sort();
}

async function lockKeys(
  transaction: Prisma.TransactionClient,
  keys: string[],
): Promise<void> {
  for (const key of keys) {
    await transaction.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${key}, 0)) IS NULL AS locked`;
  }
}

export async function isLoginAllowed(
  keys: string[],
  now: Date = new Date(),
): Promise<boolean> {
  return prisma.$transaction(async (transaction) => {
    await lockKeys(transaction, keys);
    const records = await transaction.adminLoginRateLimit.findMany({
      where: { keyHash: { in: keys } },
    });
    const activeBlock = records.some(
      (record) => record.blockedUntil && record.blockedUntil > now,
    );
    if (activeBlock) return false;

    const activeWindow = new Date(now.getTime() - WINDOW_MILLISECONDS);
    const exhaustedKeys = records
      .filter(
        (record) =>
          record.windowStartedAt > activeWindow &&
          record.failedAttempts >= MAX_ATTEMPTS,
      )
      .map((record) => record.keyHash);
    if (exhaustedKeys.length > 0) {
      await transaction.adminLoginRateLimit.updateMany({
        where: { keyHash: { in: exhaustedKeys }, blockedUntil: null },
        data: { blockedUntil: new Date(now.getTime() + BLOCK_MILLISECONDS) },
      });
      return false;
    }

    return true;
  });
}

export async function recordFailedLogin(
  keys: string[],
  now: Date = new Date(),
): Promise<void> {
  await prisma.$transaction(async (transaction) => {
    await lockKeys(transaction, keys);
    const records = await transaction.adminLoginRateLimit.findMany({
      where: { keyHash: { in: keys } },
    });
    if (
      records.some(
        (record) => record.blockedUntil && record.blockedUntil > now,
      )
    ) {
      return;
    }

    const activeWindow = new Date(now.getTime() - WINDOW_MILLISECONDS);
    const recordByKey = new Map(
      records.map((record) => [record.keyHash, record]),
    );
    for (const keyHash of keys) {
      const record = recordByKey.get(keyHash);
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
        continue;
      }

      const failedAttempts = Math.min(
        record.failedAttempts + 1,
        MAX_ATTEMPTS,
      );
      await transaction.adminLoginRateLimit.update({
        where: { keyHash },
        data: {
          failedAttempts,
          blockedUntil:
            failedAttempts === MAX_ATTEMPTS
              ? new Date(now.getTime() + BLOCK_MILLISECONDS)
              : null,
          updatedAt: now,
        },
      });
    }

    await transaction.adminLoginRateLimit.deleteMany({
      where: { updatedAt: { lt: new Date(now.getTime() - RETENTION_MILLISECONDS) } },
    });
  });
}

export async function resetLoginAttempts(
  transaction: Prisma.TransactionClient,
  keys: string[],
): Promise<void> {
  await lockKeys(transaction, keys);
  await transaction.adminLoginRateLimit.deleteMany({
    where: { keyHash: { in: keys } },
  });
}

export function hashLoginIdentity(email: string): string {
  return createHmac("sha256", getAuthSecret())
    .update(`account:${email.toLowerCase()}`)
    .digest("hex");
}
