import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { LoginForm } from "@/components/admin/login-form";
import { getCurrentAdminSession } from "@/server/auth/session";

export const instant = false;

export default async function AdminLoginPage({
  searchParams,
}: {
  searchParams?: Promise<{ loggedOut?: string; passwordChanged?: string }>;
}) {
  await connection();
  if (await getCurrentAdminSession()) redirect("/admin");
  const params = await searchParams;

  return (
    <main className="grid min-h-screen place-items-center px-5 py-12">
      <section className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-sm sm:p-9">
        <Link href="/" className="display-font text-lg font-bold text-primary">
          Jeevan Raksha
        </Link>
        <p className="mt-1 text-sm text-muted-foreground">
          Doctor / clinic administrator
        </p>
        <h1 className="mt-8 text-3xl font-bold">Admin sign in</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Sign in to manage the clinic workspace.
        </p>
        {params?.passwordChanged === "1" ? (
          <p className="mt-5 rounded-lg bg-secondary px-3 py-2 text-sm" role="status">
            Password updated. Sign in with your new password.
          </p>
        ) : params?.loggedOut === "1" ? (
          <p className="mt-5 rounded-lg bg-secondary px-3 py-2 text-sm" role="status">
            You have been signed out.
          </p>
        ) : null}
        <div className="mt-7">
          <LoginForm />
        </div>
      </section>
    </main>
  );
}
