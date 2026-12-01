"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AppointmentStatus } from "@/generated/prisma/client";
import {
  AppointmentNoShowTooEarlyError,
  AppointmentNotFoundError,
  AppointmentStatusConflictError,
  AppointmentTransitionNotAllowedError,
  transitionAppointmentStatus,
} from "@/server/appointments/admin";
import {
  appointmentListInputSchema,
  appointmentStatusActionInputSchema,
} from "@/server/appointments/schemas";
import {
  InvalidAppointmentCursorError,
  listAppointmentPage,
  type AppointmentListFilters,
  type AppointmentPage,
} from "@/server/appointments/repository";
import { changeAdminPasswordInputSchema } from "@/server/auth/schemas";
import { changeAdminPassword, revokeAdminSession } from "@/server/auth/service";
import { ADMIN_SESSION_COOKIE } from "@/server/auth/constants";
import { requireCurrentAdminSession } from "@/server/auth/session";
import { clearAdminSessionCookie } from "@/server/auth/session-cookie";

export interface PasswordChangeFormState {
  error?: string;
}

export interface AppointmentStatusFormState {
  error?: string;
  success?: string;
  page?: AppointmentPage;
}

export interface AppointmentListFormState {
  page: AppointmentPage;
  filters: AppointmentListFilters;
}

export interface AppointmentListActionResult {
  page?: AppointmentPage;
  filters?: AppointmentListFilters;
  error?: string;
}

function getOptionalFormValue(value: FormDataEntryValue | null) {
  return value === null ||
    (typeof value === "string" && value.trim() === "")
    ? undefined
    : value;
}

function getAppointmentListInput(formData: FormData) {
  return appointmentListInputSchema.safeParse({
    search: getOptionalFormValue(formData.get("search")),
    status: getOptionalFormValue(formData.get("status")),
    dateFrom: getOptionalFormValue(formData.get("dateFrom")),
    dateTo: getOptionalFormValue(formData.get("dateTo")),
    cursor: getOptionalFormValue(formData.get("cursor")),
    direction: getOptionalFormValue(formData.get("direction")) ?? "next",
  });
}

export async function logoutAction(): Promise<void> {
  const cookieStore = await cookies();
  try {
    await revokeAdminSession(cookieStore.get(ADMIN_SESSION_COOKIE)?.value);
  } finally {
    await clearAdminSessionCookie();
  }
  redirect("/admin/login?loggedOut=1");
}

export async function changePasswordAction(
  _previousState: PasswordChangeFormState,
  formData: FormData,
): Promise<PasswordChangeFormState> {
  const session = await requireCurrentAdminSession();
  const input = changeAdminPasswordInputSchema.safeParse({
    currentPassword: formData.get("currentPassword"),
    newPassword: formData.get("newPassword"),
    confirmPassword: formData.get("confirmPassword"),
  });
  if (!input.success) {
    return {
      error:
        input.error.issues[0]?.message ??
        "Enter a valid current and new password.",
    };
  }

  const changed = await changeAdminPassword(
    session.user.id,
    input.data.currentPassword,
    input.data.newPassword,
  );
  if (!changed) {
    return { error: "The current password is incorrect." };
  }

  await clearAdminSessionCookie();
  redirect("/admin/login?passwordChanged=1");
}

export async function changeAppointmentStatusAction(
  formData: FormData,
): Promise<AppointmentStatusFormState> {
  const session = await requireCurrentAdminSession();
  const input = appointmentStatusActionInputSchema.safeParse({
    appointmentId: formData.get("appointmentId"),
    expectedStatus: formData.get("expectedStatus"),
    targetStatus: formData.get("targetStatus"),
  });
  if (!input.success) {
    return { error: "The appointment action is invalid. Refresh and try again." };
  }
  const filters = getAppointmentListInput(formData);
  if (!filters.success) {
    return { error: "The appointment filters are invalid. Refresh and try again." };
  }

  try {
    await transitionAppointmentStatus(input.data, session.user.id);
  } catch (error) {
    if (error instanceof AppointmentNotFoundError) {
      return { error: "This appointment could not be found. Refresh the list." };
    }
    if (error instanceof AppointmentNoShowTooEarlyError) {
      return {
        error:
          "An appointment can be marked no-show only 15 minutes after its scheduled start.",
      };
    }
    if (
      error instanceof AppointmentTransitionNotAllowedError ||
      error instanceof AppointmentStatusConflictError
    ) {
      return {
        error:
          "The appointment status has changed or this action is no longer allowed. Refresh and review it.",
      };
    }
    throw error;
  }

  const page = await listAppointmentPage({
    search: filters.data.search,
    status: filters.data.status,
    dateFrom: filters.data.dateFrom,
    dateTo: filters.data.dateTo,
  });
  return {
    success:
      input.data.targetStatus === AppointmentStatus.NO_SHOW
        ? "Appointment marked as no-show."
        : "Appointment status updated.",
    page,
  };
}

export async function searchAdminAppointmentsAction(
  formData: FormData,
): Promise<AppointmentListActionResult> {
  await requireCurrentAdminSession();
  const input = getAppointmentListInput(formData);
  if (!input.success) {
    return {
      error: input.error.issues[0]?.message ?? "Check the appointment filters.",
    };
  }

  try {
    const page = await listAppointmentPage(input.data);
    return {
      page,
      filters: {
        search: input.data.search,
        status: input.data.status,
        dateFrom: input.data.dateFrom,
        dateTo: input.data.dateTo,
      },
    };
  } catch (error) {
    if (error instanceof InvalidAppointmentCursorError) {
      return {
        error: "That appointment page is no longer available. Try the first page.",
      };
    }
    throw error;
  }
}
