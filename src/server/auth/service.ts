import "server-only";
import { prisma } from "@/server/db/client";
import { createSessionToken, hashSessionToken } from "./crypto";
import { hashAdminPassword, verifyAdminPassword } from "./password";
import { ADMIN_SESSION_LIFETIME_MS } from "./constants";
import { initialAdminInputSchema } from "./schemas";
import {
  createLoginRateLimitKeys,
  hashLoginIdentity,
  isLoginAllowed,
  recordFailedLogin,
  resetLoginAttempts,
} from "./rate-limit";

export interface AdminLoginResult {
  token: string;
  expiresAt: Date;
  user: {
    id: string;
    name: string;
    email: string;
  };
}

export async function authenticateAdmin(
  email: string,
  password: string,
  ipAddress: string,
  now: Date = new Date(),
): Promise<AdminLoginResult | null> {
  const normalizedEmail = email.trim().toLowerCase();
  const rateLimitKeys = createLoginRateLimitKeys(normalizedEmail, ipAddress);
  if (!(await isLoginAllowed(rateLimitKeys, now))) return null;

  const user = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    select: {
      id: true,
      name: true,
      email: true,
      passwordHash: true,
      isActive: true,
    },
  });
  const passwordMatches =
    user?.isActive === true
      ? await verifyAdminPassword(user.passwordHash, password)
      : (await hashAdminPassword(password), false);

  if (!user || !user.isActive || !passwordMatches) {
    await recordFailedLogin(rateLimitKeys, now);
    await prisma.auditLog.create({
      data: {
        userId: user?.id ?? null,
        action: "ADMIN_LOGIN_FAILED",
        entityType: "User",
        entityId: user?.id ?? hashLoginIdentity(normalizedEmail),
      },
    });
    return null;
  }

  const token = createSessionToken();
  const expiresAt = new Date(now.getTime() + ADMIN_SESSION_LIFETIME_MS);
  const sessionCreated = await prisma.$transaction(async (transaction) => {
    const activeUser = await transaction.user.findFirst({
      where: { id: user.id, isActive: true },
      select: { id: true },
    });
    if (!activeUser) return false;

    await resetLoginAttempts(transaction, rateLimitKeys);
    await transaction.adminSession.create({
      data: {
        tokenHash: hashSessionToken(token),
        userId: user.id,
        createdAt: now,
        expiresAt,
      },
    });
    await transaction.adminSession.deleteMany({
      where: {
        OR: [
          { expiresAt: { lt: new Date(now.getTime() - 24 * 60 * 60_000) } },
          { revokedAt: { lt: new Date(now.getTime() - 24 * 60 * 60_000) } },
        ],
      },
    });
    await transaction.auditLog.create({
      data: {
        userId: user.id,
        action: "ADMIN_LOGIN_SUCCEEDED",
        entityType: "User",
        entityId: user.id,
      },
    });
    return true;
  });
  if (!sessionCreated) return null;

  return {
    token,
    expiresAt,
    user: { id: user.id, name: user.name, email: user.email },
  };
}

export async function revokeAdminSession(
  token: string | null | undefined,
  now: Date = new Date(),
): Promise<void> {
  if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) return;
  const tokenHash = hashSessionToken(token);

  await prisma.$transaction(async (transaction) => {
    const session = await transaction.adminSession.findUnique({
      where: { tokenHash },
      select: { id: true, userId: true, revokedAt: true },
    });
    if (!session || session.revokedAt) return;

    await transaction.adminSession.update({
      where: { id: session.id },
      data: { revokedAt: now },
    });
    await transaction.auditLog.create({
      data: {
        userId: session.userId,
        action: "ADMIN_LOGOUT",
        entityType: "AdminSession",
        entityId: session.id,
      },
    });
  });
}

export async function changeAdminPassword(
  userId: string,
  currentPassword: string,
  newPassword: string,
  now: Date = new Date(),
): Promise<boolean> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, passwordHash: true, isActive: true },
  });
  if (!user?.isActive) return false;
  if (!(await verifyAdminPassword(user.passwordHash, currentPassword))) {
    return false;
  }

  const passwordHash = await hashAdminPassword(newPassword);
  await prisma.$transaction(async (transaction) => {
    const updated = await transaction.user.updateMany({
      where: { id: user.id, isActive: true, passwordHash: user.passwordHash },
      data: { passwordHash, updatedAt: now },
    });
    if (updated.count !== 1) {
      throw new Error("The administrator password changed during this request.");
    }
    await transaction.adminSession.updateMany({
      where: { userId: user.id, revokedAt: null },
      data: { revokedAt: now },
    });
    await transaction.auditLog.create({
      data: {
        userId: user.id,
        action: "ADMIN_PASSWORD_CHANGED",
        entityType: "User",
        entityId: user.id,
      },
    });
  });

  return true;
}

export class InitialAdminAlreadyExistsError extends Error {
  constructor() {
    super("An administrator already exists; initial setup is one-time only.");
    this.name = "InitialAdminAlreadyExistsError";
  }
}

export async function createInitialAdmin(input: {
  name: string;
  email: string;
  password: string;
}): Promise<{ id: string }> {
  const parsedInput = initialAdminInputSchema.parse(input);
  const passwordHash = await hashAdminPassword(parsedInput.password);

  return prisma.$transaction(async (transaction) => {
    await transaction.$queryRaw`SELECT pg_advisory_xact_lock(681294166) IS NULL AS locked`;
    if ((await transaction.user.count()) !== 0) {
      throw new InitialAdminAlreadyExistsError();
    }

    const user = await transaction.user.create({
      data: {
        name: parsedInput.name,
        email: parsedInput.email,
        passwordHash,
      },
      select: { id: true },
    });
    await transaction.auditLog.create({
      data: {
        userId: user.id,
        action: "ADMIN_INITIAL_SETUP",
        entityType: "User",
        entityId: user.id,
      },
    });
    return user;
  });
}
