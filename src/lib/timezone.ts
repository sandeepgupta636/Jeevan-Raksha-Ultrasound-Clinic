import { formatInTimeZone } from "date-fns-tz";
import { siteConfig } from "@/lib/config/site";

export const CLINIC_TIME_ZONE = siteConfig.clinicTimeZone;

export function formatClinicDate(date: Date): string {
  return formatInTimeZone(date, CLINIC_TIME_ZONE, "EEE, d MMM yyyy");
}

export function formatClinicDateTime(date: Date): string {
  return formatInTimeZone(date, CLINIC_TIME_ZONE, "EEE, d MMM yyyy 'at' h:mm a");
}
