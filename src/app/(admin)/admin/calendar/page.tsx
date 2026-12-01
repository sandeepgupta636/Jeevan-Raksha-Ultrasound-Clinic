import { connection } from "next/server";
import { formatInTimeZone } from "date-fns-tz";
import { AdminCalendar } from "@/components/admin/admin-calendar";
import { CLINIC_TIME_ZONE } from "@/lib/timezone";
import { getAdminCalendarData } from "@/server/appointments/dashboard";

export default async function AdminCalendarPage() {
  await connection();
  const date = formatInTimeZone(new Date(), CLINIC_TIME_ZONE, "yyyy-MM-dd");
  const initialData = await getAdminCalendarData({ date, view: "month" });

  return (
    <div className="mx-auto grid w-full max-w-7xl gap-6">
      <div>
        <p className="text-sm font-semibold uppercase tracking-[0.14em] text-primary">
          Admin workspace
        </p>
        <h1 className="mt-2 text-3xl font-bold sm:text-4xl">Appointment calendar</h1>
      </div>
      <AdminCalendar initialData={initialData} />
    </div>
  );
}
