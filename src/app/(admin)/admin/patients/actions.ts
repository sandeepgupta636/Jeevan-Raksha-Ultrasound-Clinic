"use server";

import { requireCurrentAdminSession } from "@/server/auth/session";
import {
  InvalidPatientCursorError,
  InvalidPatientHistoryCursorError,
  getPatientHistoryPage,
  listPatientPage,
  type PatientAppointmentPage,
  type PatientPage,
} from "@/server/patients/repository";
import {
  patientHistoryInputSchema,
  patientListInputSchema,
  type PatientListFilters,
} from "@/server/patients/schemas";

export interface PatientListActionResult {
  page?: PatientPage;
  filters?: PatientListFilters;
  error?: string;
}

export interface PatientHistoryActionResult {
  page?: PatientAppointmentPage;
  error?: string;
}

function getOptionalFormValue(value: FormDataEntryValue | null) {
  return value === null ||
    (typeof value === "string" && value.trim() === "")
    ? undefined
    : value;
}

export async function searchAdminPatientsAction(
  formData: FormData,
): Promise<PatientListActionResult> {
  await requireCurrentAdminSession();

  const input = patientListInputSchema.safeParse({
    search: getOptionalFormValue(formData.get("search")),
    limit: getOptionalFormValue(formData.get("limit")) ?? 25,
    cursor: getOptionalFormValue(formData.get("cursor")),
    direction: getOptionalFormValue(formData.get("direction")) ?? "next",
  });
  if (!input.success) {
    return {
      error: input.error.issues[0]?.message ?? "Check the patient search.",
    };
  }

  try {
    const page = await listPatientPage(input.data);
    return {
      page,
      filters: {
        search: input.data.search,
        limit: input.data.limit,
      },
    };
  } catch (error) {
    if (error instanceof InvalidPatientCursorError) {
      return {
        error: "That patient page is no longer available. Try the first page.",
      };
    }
    throw error;
  }
}

export async function searchAdminPatientHistoryAction(
  formData: FormData,
): Promise<PatientHistoryActionResult> {
  await requireCurrentAdminSession();

  const input = patientHistoryInputSchema.safeParse({
    patientId: getOptionalFormValue(formData.get("patientId")),
    limit: getOptionalFormValue(formData.get("limit")) ?? 25,
    cursor: getOptionalFormValue(formData.get("cursor")),
    direction: getOptionalFormValue(formData.get("direction")) ?? "next",
  });
  if (!input.success) {
    return {
      error: input.error.issues[0]?.message ?? "Check the appointment history.",
    };
  }

  try {
    const result = await getPatientHistoryPage(input.data);
    if (!result) return { error: "This patient record could not be found." };
    return { page: result.history };
  } catch (error) {
    if (error instanceof InvalidPatientHistoryCursorError) {
      return {
        error: "That history page is no longer available. Try the first page.",
      };
    }
    throw error;
  }
}
