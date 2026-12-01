import { connection } from "next/server";
import { AppointmentList } from "@/components/admin/appointment-list";
import { listAppointmentPage } from "@/server/appointments/repository";

export const instant = false;

export default async function AdminAppointmentsPage() {
  await connection();
  const page = await listAppointmentPage();

  return <AppointmentList initialPage={page} />;
}
