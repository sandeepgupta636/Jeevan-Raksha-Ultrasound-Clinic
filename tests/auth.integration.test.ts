import { randomBytes, randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PrismaClient } from "../src/generated/prisma/client";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

function databaseName(connectionString: string, label: string): string {
  let url: URL;
  try {
    url = new URL(connectionString);
  } catch {
    throw new Error(`${label} must be a PostgreSQL connection URL.`);
  }
  if (!["postgres:", "postgresql:"].includes(url.protocol)) {
    throw new Error(`${label} must use PostgreSQL.`);
  }
  return decodeURIComponent(url.pathname.replace(/^\/+/, ""));
}

if (testDatabaseUrl) {
  if (databaseName(testDatabaseUrl, "TEST_DATABASE_URL") !== "jeevan_raksha_test") {
    throw new Error("Authentication tests require jeevan_raksha_test.");
  }
  if (
    process.env.DATABASE_URL &&
    databaseName(process.env.DATABASE_URL, "DATABASE_URL") ===
      databaseName(testDatabaseUrl, "TEST_DATABASE_URL")
  ) {
    throw new Error("Authentication tests must not use the development database.");
  }
}

if (!testDatabaseUrl) {
  console.info("Authentication integration tests skipped: TEST_DATABASE_URL is not configured.");
}

describe.skipIf(!testDatabaseUrl)("Doctor/admin authentication integration", () => {
  let prisma: PrismaClient | undefined;
  let auth: typeof import("../src/server/auth/service");
  let passwords: typeof import("../src/server/auth/password");
  let sessions: typeof import("../src/server/auth/session");
  let crypto: typeof import("../src/server/auth/crypto");
  let rateLimit: typeof import("../src/server/auth/rate-limit");
  let verifiedTestDatabase = false;
  const userIds: string[] = [];
  const sessionTokens: string[] = [];
  const rateLimitKeys = new Set<string>();
  const unknownLoginAuditIds = new Set<string>();

  function getPrisma(): PrismaClient {
    if (!prisma) throw new Error("Test database client is not initialized.");
    return prisma;
  }

  async function createAdmin() {
    const user = await getPrisma().user.create({
      data: {
        name: "Integration Admin",
        email: `admin-${randomUUID()}@example.invalid`,
        passwordHash: await passwords.hashAdminPassword("Old-test-password-2026!"),
      },
      select: { id: true, name: true, email: true },
    });
    userIds.push(user.id);
    return user;
  }

  function trackRateLimit(email: string, ipAddress: string): void {
    for (const key of rateLimit.createLoginRateLimitKeys(email, ipAddress)) {
      rateLimitKeys.add(key);
    }
  }

  beforeAll(async () => {
    if (!testDatabaseUrl) {
      throw new Error("TEST_DATABASE_URL is required for authentication integration tests.");
    }
    process.env.DATABASE_URL = testDatabaseUrl;
    if (
      !process.env.AUTH_SECRET ||
      process.env.AUTH_SECRET.length < 32 ||
      /(replace|change-me|example|placeholder)/i.test(process.env.AUTH_SECRET)
    ) {
      process.env.AUTH_SECRET = randomBytes(32).toString("base64url");
    }

    ({ prisma } = await import("../src/server/db/client"));
    auth = await import("../src/server/auth/service");
    passwords = await import("../src/server/auth/password");
    sessions = await import("../src/server/auth/session");
    crypto = await import("../src/server/auth/crypto");
    rateLimit = await import("../src/server/auth/rate-limit");

    await prisma.$connect();
    const connection = await prisma.$queryRaw<
      Array<{ database: string; timezone: string }>
    >`SELECT current_database() AS database, current_setting('TimeZone') AS timezone`;
    if (
      connection[0]?.database !== "jeevan_raksha_test" ||
      connection[0]?.timezone !== "UTC"
    ) {
      throw new Error(
        "Authentication tests stopped before writing: connection is not the isolated UTC test database.",
      );
    }
    verifiedTestDatabase = true;
  });

  afterAll(async () => {
    if (!prisma) return;
    if (verifiedTestDatabase) {
      const sessionHashes = sessionTokens.map(crypto.hashSessionToken);
      await prisma.auditLog.deleteMany({
        where: {
          OR: [
            { userId: { in: userIds } },
            { entityType: "User", entityId: { in: [...unknownLoginAuditIds] } },
          ],
        },
      });
      if (sessionHashes.length > 0) {
        await prisma.adminSession.deleteMany({
          where: { tokenHash: { in: sessionHashes } },
        });
      }
      if (rateLimitKeys.size > 0) {
        await prisma.adminLoginRateLimit.deleteMany({
          where: { keyHash: { in: [...rateLimitKeys] } },
        });
      }
      if (userIds.length > 0) {
        await prisma.user.deleteMany({ where: { id: { in: userIds } } });
      }
    }
    await prisma.$disconnect();
  });

  it("authenticates an active admin and creates an opaque eight-hour session", async () => {
    const user = await createAdmin();
    const now = new Date("2031-02-03T04:05:06.000Z");
    const ipAddress = `test-${randomUUID()}`;
    trackRateLimit(user.email, ipAddress);

    const result = await auth.authenticateAdmin(
      user.email,
      "Old-test-password-2026!",
      ipAddress,
      now,
    );
    expect(result?.user.id).toBe(user.id);
    expect(result?.expiresAt.getTime()).toBe(now.getTime() + 8 * 60 * 60_000);
    if (!result) throw new Error("Expected an authenticated admin.");

    sessionTokens.push(result.token);
    const stored = await getPrisma().adminSession.findUniqueOrThrow({
      where: { tokenHash: crypto.hashSessionToken(result.token) },
    });
    expect(stored.tokenHash).not.toBe(result.token);
    expect(await sessions.getAdminSessionByToken(result.token, now)).toMatchObject({
      user: { id: user.id, email: user.email },
    });
    const keys = rateLimit.createLoginRateLimitKeys(user.email, ipAddress);
    expect(
      await getPrisma().adminLoginRateLimit.count({
        where: { keyHash: { in: keys } },
      }),
    ).toBe(0);
  });

  it("rejects an incorrect password and an unknown user without revealing which failed", async () => {
    const user = await createAdmin();
    const badPasswordIp = `test-${randomUUID()}`;
    const unknownEmail = `missing-${randomUUID()}@example.invalid`;
    const unknownIp = `test-${randomUUID()}`;
    trackRateLimit(user.email, badPasswordIp);
    trackRateLimit(unknownEmail, unknownIp);
    unknownLoginAuditIds.add(rateLimit.hashLoginIdentity(unknownEmail));

    expect(
      await auth.authenticateAdmin(
        user.email,
        "Incorrect-test-password!",
        badPasswordIp,
      ),
    ).toBeNull();
    expect(
      await auth.authenticateAdmin(
        unknownEmail,
        "Incorrect-test-password!",
        unknownIp,
      ),
    ).toBeNull();
  });

  it("blocks after five attempts and allows a new window after the block", async () => {
    const user = await createAdmin();
    const ipAddress = `test-${randomUUID()}`;
    const now = new Date("2031-04-05T06:07:08.000Z");
    trackRateLimit(user.email, ipAddress);
    const keys = rateLimit.createLoginRateLimitKeys(user.email, ipAddress);
    await Promise.all(
      Array.from({ length: 8 }, () => rateLimit.recordFailedLogin(keys, now)),
    );
    expect(
      await auth.authenticateAdmin(
        user.email,
        "Old-test-password-2026!",
        ipAddress,
        now,
      ),
    ).toBeNull();

    const records = await getPrisma().adminLoginRateLimit.findMany({
      where: { keyHash: { in: keys } },
    });
    expect(records).toHaveLength(2);
    expect(
      records.every(
        (record) =>
          record.blockedUntil !== null && record.failedAttempts === 5,
      ),
    ).toBe(true);
    expect(
      await rateLimit.isLoginAllowed(
        keys,
        new Date(now.getTime() + 16 * 60_000),
      ),
    ).toBe(true);
  });

  it("revokes sessions on logout and expires them at the absolute deadline", async () => {
    const user = await createAdmin();
    const ipAddress = `test-${randomUUID()}`;
    trackRateLimit(user.email, ipAddress);
    const now = new Date("2031-05-06T07:08:09.000Z");
    const logoutSession = await auth.authenticateAdmin(
      user.email,
      "Old-test-password-2026!",
      ipAddress,
      now,
    );
    if (!logoutSession) throw new Error("Expected a valid login.");
    sessionTokens.push(logoutSession.token);
    await auth.revokeAdminSession(logoutSession.token, now);
    expect(await sessions.getAdminSessionByToken(logoutSession.token, now)).toBeNull();

    const expiryIp = `test-${randomUUID()}`;
    trackRateLimit(user.email, expiryIp);
    const expiringSession = await auth.authenticateAdmin(
      user.email,
      "Old-test-password-2026!",
      expiryIp,
      now,
    );
    if (!expiringSession) throw new Error("Expected a valid login.");
    sessionTokens.push(expiringSession.token);
    expect(
      await sessions.getAdminSessionByToken(
        expiringSession.token,
        new Date(expiringSession.expiresAt.getTime() + 1),
      ),
    ).toBeNull();
  });

  it("changes the password, revokes active sessions, and requires the new password", async () => {
    const user = await createAdmin();
    const ipAddress = `test-${randomUUID()}`;
    trackRateLimit(user.email, ipAddress);
    const login = await auth.authenticateAdmin(
      user.email,
      "Old-test-password-2026!",
      ipAddress,
    );
    if (!login) throw new Error("Expected a valid login.");
    sessionTokens.push(login.token);

    expect(
      await auth.changeAdminPassword(
        user.id,
        "Old-test-password-2026!",
        "New-test-password-2031!",
      ),
    ).toBe(true);
    expect(await sessions.getAdminSessionByToken(login.token)).toBeNull();
    const oldPasswordIp = `test-${randomUUID()}`;
    trackRateLimit(user.email, oldPasswordIp);
    expect(
      await auth.authenticateAdmin(
        user.email,
        "Old-test-password-2026!",
        oldPasswordIp,
      ),
    ).toBeNull();

    const newIp = `test-${randomUUID()}`;
    trackRateLimit(user.email, newIp);
    expect(
      (await auth.authenticateAdmin(
        user.email,
        "New-test-password-2031!",
        newIp,
      ))?.user.id,
    ).toBe(user.id);
  });

  it("prevents initial setup from creating a second administrator", async () => {
    await createAdmin();
    const countBefore = await getPrisma().user.count();

    await expect(
      auth.createInitialAdmin({
        name: "Duplicate Setup",
        email: `duplicate-${randomUUID()}@example.invalid`,
        password: "One-time-test-password!",
      }),
    ).rejects.toBeInstanceOf(auth.InitialAdminAlreadyExistsError);
    expect(await getPrisma().user.count()).toBe(countBefore);
  });
});
