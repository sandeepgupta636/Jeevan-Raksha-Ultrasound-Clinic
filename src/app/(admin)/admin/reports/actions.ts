"use server";

import { requireCurrentAdminSession } from "@/server/auth/session";
import {
  getAppointmentReport,
  type AppointmentReport,
} from "@/server/reports/repository";
import { appointmentReportInputSchema } from "@/server/reports/schemas";

export interface AppointmentReportActionResult {
  report?: AppointmentReport;
  error?: string;
}

function getOptionalFormValue(value: FormDataEntryValue | null) {
  return value === null ||
    (typeof value === "string" && value.trim() === "")
    ? undefined
    : value;
}

export async function searchAppointmentReportAction(
  formData: FormData,
): Promise<AppointmentReportActionResult> {
  await requireCurrentAdminSession();

  const input = appointmentReportInputSchema.safeParse({
    dateFrom: getOptionalFormValue(formData.get("dateFrom")),
    dateTo: getOptionalFormValue(formData.get("dateTo")),
  });
  if (!input.success) {
    return {
      error: input.error.issues[0]?.message ?? "Choose a valid date range.",
    };
  }

  return { report: await getAppointmentReport(input.data) };
}
