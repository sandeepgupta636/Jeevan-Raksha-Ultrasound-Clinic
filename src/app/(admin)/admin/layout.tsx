import type { ReactNode } from "react";
import { connection } from "next/server";
import { AdminShell } from "@/components/admin/admin-shell";
import { requireCurrentAdminSession } from "@/server/auth/session";

export const instant = false;

export default async function AdminLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  await connection();
  const session = await requireCurrentAdminSession();

  return <AdminShell user={session.user}>{children}</AdminShell>;
}
