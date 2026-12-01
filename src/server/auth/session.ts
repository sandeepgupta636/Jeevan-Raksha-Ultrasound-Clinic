import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "@/server/db/client";
import { hashSessionToken } from "./crypto";
import { ADMIN_SESSION_COOKIE } from "./constants";

export { ADMIN_SESSION_COOKIE, ADMIN_SESSION_LIFETIME_MS } from "./constants";

export interface AdminSession {
  id: string;
  expiresAt: Date;
  user: {
    id: string;
    name: string;
    email: string;
  };
}

function isSessionToken(value: string): boolean {
  return /^[A-Za-z0-9_-]{43}$/.test(value);
}

export async function getAdminSessionByToken(
  token: string | null | undefined,
  now: Date = new Date(),
): Promise<AdminSession | null> {
  if (!token || !isSessionToken(token)) return null;

  const session = await prisma.adminSession.findUnique({
    where: { tokenHash: hashSessionToken(token) },
    select: {
      id: true,
      expiresAt: true,
      revokedAt: true,
      user: {
        select: { id: true, name: true, email: true, isActive: true },
      },
    },
  });
  if (!session) return null;

  if (
    session.revokedAt ||
    session.expiresAt <= now ||
    !session.user.isActive
  ) {
    if (!session.revokedAt) {
      await prisma.adminSession.updateMany({
        where: { id: session.id, revokedAt: null },
        data: { revokedAt: now },
      });
    }
    return null;
  }

  return {
    id: session.id,
    expiresAt: session.expiresAt,
    user: {
      id: session.user.id,
      name: session.user.name,
      email: session.user.email,
    },
  };
}

export async function getCurrentAdminSession(): Promise<AdminSession | null> {
  const cookieStore = await cookies();
  return getAdminSessionByToken(
    cookieStore.get(ADMIN_SESSION_COOKIE)?.value,
  );
}

export async function requireCurrentAdminSession(): Promise<AdminSession> {
  const session = await getCurrentAdminSession();
  if (!session) redirect("/admin/login");
  return session;
}

export function getSessionTokenFromRequest(request: Request): string | null {
  const cookieHeader = request.headers.get("cookie");
  if (!cookieHeader) return null;

  for (const pair of cookieHeader.split(";")) {
    const separator = pair.indexOf("=");
    if (separator < 0) continue;

    const name = pair.slice(0, separator).trim();
    if (name !== ADMIN_SESSION_COOKIE) continue;

    const value = pair.slice(separator + 1).trim();
    try {
      return decodeURIComponent(value);
    } catch {
      return null;
    }
  }

  return null;
}

export async function getAdminSessionFromRequest(
  request: Request,
): Promise<AdminSession | null> {
  return getAdminSessionByToken(getSessionTokenFromRequest(request));
}
