import { connection } from "next/server";
import { ClinicSettings } from "@/components/admin/clinic-settings";
import { getClinicSettingsData } from "@/server/settings/repository";

export const instant = false;

export default async function AdminClinicSettingsPage() {
  await connection();
  const data = await getClinicSettingsData();
  return <ClinicSettings data={data} />;
}
