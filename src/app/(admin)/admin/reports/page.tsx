import { Suspense } from "react";
import { connection } from "next/server";
import { formatInTimeZone } from "date-fns-tz";
import { AppointmentReports } from "@/components/admin/appointment-reports";
import { addCalendarDays } from "@/lib/calendar/date-range";
import { CLINIC_TIME_ZONE } from "@/lib/timezone";
import { getAppointmentReport } from "@/server/reports/repository";

export default function AdminReportsPage() {
  return (
    <Suspense fallback={<ReportsLoading />}>
      <AdminReportsContent />
    </Suspense>
  );
}

async function AdminReportsContent() {
  await connection();
  const dateTo = formatInTimeZone(
    new Date(),
    CLINIC_TIME_ZONE,
    "yyyy-MM-dd",
  );
  const dateFrom = addCalendarDays(dateTo, -29);
  const report = await getAppointmentReport({ dateFrom, dateTo });

  return <AppointmentReports initialReport={report} />;
}

function ReportsLoading() {
  return (
    <div
      aria-label="Loading appointment reports"
      aria-busy="true"
      className="mx-auto grid w-full max-w-6xl gap-6"
    >
      <div>
        <p className="text-sm font-semibold uppercase tracking-[0.14em] text-primary">
          Admin workspace
        </p>
        <h1 className="mt-2 text-3xl font-bold sm:text-4xl">
          Appointment reports
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Loading report data…
        </p>
      </div>
      <div className="h-28 animate-pulse rounded-xl bg-muted" />
      <div className="h-36 animate-pulse rounded-xl bg-muted" />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }, (_, index) => (
          <div key={index} className="h-24 animate-pulse rounded-xl bg-muted" />
        ))}
      </div>
    </div>
  );
}
