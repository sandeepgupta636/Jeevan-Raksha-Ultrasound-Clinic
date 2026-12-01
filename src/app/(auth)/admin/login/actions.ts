"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { AuthConfigurationError } from "@/lib/env";
import { adminLoginInputSchema } from "@/server/auth/schemas";
import { authenticateAdmin } from "@/server/auth/service";
import { setAdminSessionCookie } from "@/server/auth/session-cookie";
import { getClientIpAddress } from "@/server/http/client-ip";

export interface LoginFormState {
  error?: string;
}

export async function loginAction(
  _previousState: LoginFormState,
  formData: FormData,
): Promise<LoginFormState> {
  const input = adminLoginInputSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!input.success) {
    return { error: "Invalid email or password." };
  }

  const requestHeaders = await headers();
  const ipAddress = getClientIpAddress(requestHeaders);
  let result: Awaited<ReturnType<typeof authenticateAdmin>>;
  try {
    result = await authenticateAdmin(
      input.data.email,
      input.data.password,
      ipAddress,
    );
  } catch (error) {
    if (error instanceof AuthConfigurationError) {
      return {
        error: "Sign-in is not configured. Contact the clinic administrator.",
      };
    }
    throw error;
  }
  if (!result) {
    return { error: "Invalid email or password." };
  }

  await setAdminSessionCookie(result.token, result.expiresAt);
  redirect("/admin");
}
