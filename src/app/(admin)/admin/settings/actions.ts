"use server";

import { revalidatePath } from "next/cache";
import { fromZonedTime } from "date-fns-tz";
import {
  blockedPeriodIdSchema,
  blockedPeriodInputSchema,
  clinicSettingsInputSchema,
  serviceIdSchema,
  serviceInputSchema,
  workingHoursWeekSchema,
} from "@/server/settings/schemas";
import {
  createBlockedPeriod,
  deleteBlockedPeriod,
  saveClinicSettings,
  saveService,
  saveWorkingHoursWeek,
  SettingsConflictError,
} from "@/server/settings/repository";
import { requireCurrentAdminSession } from "@/server/auth/session";
import { CLINIC_TIME_ZONE } from "@/lib/timezone";

export interface SettingsActionState {
  error?: string;
  success?: string;
}

function formText(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function formNumber(value: string): number | null {
  return value.trim() === "" ? null : Number(value);
}

function validationError(error: { issues: Array<{ message: string }> }): string {
  return error.issues[0]?.message ?? "Check the entered values and try again.";
}

function revalidateSettingsAndBooking(): void {
  revalidatePath("/admin/settings");
  revalidatePath("/api/services");
  revalidatePath("/api/availability");
  revalidatePath("/book-appointment");
}

function safeSettingsConflict(error: unknown): SettingsActionState | null {
  if (error instanceof SettingsConflictError) return { error: error.message };
  return null;
}

export async function saveClinicSettingsAction(
  _previousState: SettingsActionState,
  formData: FormData,
): Promise<SettingsActionState> {
  const session = await requireCurrentAdminSession();
  const bookingEnabled = formText(formData, "bookingEnabled");
  if (bookingEnabled !== "true" && bookingEnabled !== "false") {
    return { error: "Choose whether public booking is enabled or disabled." };
  }
  const input = clinicSettingsInputSchema.safeParse({
    timezone: CLINIC_TIME_ZONE,
    defaultAppointmentDurationMinutes:
      formNumber(formText(formData, "defaultAppointmentDurationMinutes")),
    minimumAdvanceMinutes: formNumber(
      formText(formData, "minimumAdvanceMinutes"),
    ),
    maximumAdvanceDays: formNumber(formText(formData, "maximumAdvanceDays")),
    calendarDisplayPreference: formText(
      formData,
      "calendarDisplayPreference",
    ),
    bookingEnabled: bookingEnabled === "true",
  });
  if (!input.success) return { error: validationError(input.error) };

  try {
    await saveClinicSettings(input.data, session.user.id);
  } catch (error) {
    const knownError = safeSettingsConflict(error);
    if (knownError) return knownError;
    throw error;
  }
  revalidateSettingsAndBooking();
  return { success: "Clinic booking settings saved." };
}

export async function saveServiceAction(
  _previousState: SettingsActionState,
  formData: FormData,
): Promise<SettingsActionState> {
  const session = await requireCurrentAdminSession();
  const activeValue = formText(formData, "isActive");
  if (activeValue !== "" && activeValue !== "on") {
    return { error: "The service activation value is invalid." };
  }
  const input = serviceInputSchema.safeParse({
    name: formText(formData, "name"),
    description: formText(formData, "description"),
    durationMinutes: formText(formData, "durationMinutes"),
    displayOrder: formText(formData, "displayOrder"),
    isActive: activeValue === "on",
  });
  if (!input.success) return { error: validationError(input.error) };

  const rawId = formText(formData, "serviceId").trim();
  let serviceId: string | undefined;
  if (rawId) {
    const parsedId = serviceIdSchema.safeParse(rawId);
    if (!parsedId.success) return { error: "The service identifier is invalid." };
    serviceId = parsedId.data;
  }

  try {
    await saveService(input.data, serviceId, session.user.id);
  } catch (error) {
    const knownError = safeSettingsConflict(error);
    if (knownError) return knownError;
    throw error;
  }
  revalidateSettingsAndBooking();
  return { success: serviceId ? "Service updated." : "Service created." };
}

export async function saveWorkingHoursWeekAction(
  _previousState: SettingsActionState,
  formData: FormData,
): Promise<SettingsActionState> {
  const session = await requireCurrentAdminSession();
  const openValues = Array.from({ length: 7 }, (_, dayOfWeek) =>
    formText(formData, `isOpen-${dayOfWeek}`),
  );
  if (openValues.some((value) => value !== "" && value !== "on")) {
    return { error: "One of the weekday open/closed selections is invalid." };
  }
  const input = workingHoursWeekSchema.safeParse(
    openValues.map((openValue, dayOfWeek) => {
      const isOpen = openValue === "on";
      return isOpen
        ? {
            dayOfWeek,
            isOpen: true,
            openingTime: formText(formData, `openingTime-${dayOfWeek}`),
            closingTime: formText(formData, `closingTime-${dayOfWeek}`),
          }
        : { dayOfWeek, isOpen: false };
    }),
  );
  if (!input.success) return { error: validationError(input.error) };

  try {
    await saveWorkingHoursWeek(input.data, session.user.id);
  } catch (error) {
    const knownError = safeSettingsConflict(error);
    if (knownError) return knownError;
    throw error;
  }
  revalidateSettingsAndBooking();
  return { success: "Weekly working hours saved." };
}

export async function createBlockedPeriodAction(
  _previousState: SettingsActionState,
  formData: FormData,
): Promise<SettingsActionState> {
  const session = await requireCurrentAdminSession();
  const input = blockedPeriodInputSchema.safeParse({
    startDate: formText(formData, "startDate"),
    startTime: formText(formData, "startTime"),
    endDate: formText(formData, "endDate"),
    endTime: formText(formData, "endTime"),
    reason: formText(formData, "reason"),
  });
  if (!input.success) return { error: validationError(input.error) };

  const startDateTime = fromZonedTime(
    `${input.data.startDate}T${input.data.startTime}:00`,
    CLINIC_TIME_ZONE,
  );
  const endDateTime = fromZonedTime(
    `${input.data.endDate}T${input.data.endTime}:00`,
    CLINIC_TIME_ZONE,
  );
  if (startDateTime >= endDateTime) {
    return { error: "The blocked period must end after it starts." };
  }

  try {
    await createBlockedPeriod(
      input.data,
      startDateTime,
      endDateTime,
      session.user.id,
    );
  } catch (error) {
    const knownError = safeSettingsConflict(error);
    if (knownError) return knownError;
    throw error;
  }
  revalidateSettingsAndBooking();
  return { success: "Blocked period added." };
}

export async function deleteBlockedPeriodAction(
  _previousState: SettingsActionState,
  formData: FormData,
): Promise<SettingsActionState> {
  const session = await requireCurrentAdminSession();
  const periodId = blockedPeriodIdSchema.safeParse(
    formText(formData, "blockedPeriodId"),
  );
  if (!periodId.success) return { error: "The blocked period identifier is invalid." };

  try {
    await deleteBlockedPeriod(periodId.data, session.user.id);
  } catch (error) {
    const knownError = safeSettingsConflict(error);
    if (knownError) return knownError;
    throw error;
  }
  revalidateSettingsAndBooking();
  return { success: "Blocked period removed." };
}
