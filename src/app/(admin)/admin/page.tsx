import { Suspense } from "react";
import { connection } from "next/server";
import Link from "next/link";
import {
  CalendarDays,
  CheckCircle2,
  CircleAlert,
  Clock3,
  UserRoundCheck,
  XCircle,
} from "lucide-react";
import { AppointmentStatusBadge } from "@/components/admin/appointment-status-badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  CalendarDateError,
  toBikramSambatDate,
} from "@/lib/calendar/bs-ad";
import { CLINIC_TIME_ZONE } from "@/lib/timezone";
import { getAdminDashboardData } from "@/server/appointments/dashboard";
import { formatInTimeZone, fromZonedTime } from "date-fns-tz";

const statisticCards = [
  { key: "todayCount", label: "Today's appointments", icon: CalendarDays, today: true },
  { key: "pendingCount", label: "Pending", icon: Clock3 },
  { key: "confirmedCount", label: "Confirmed", icon: UserRoundCheck },
  { key: "checkedInCount", label: "Checked in", icon: UserRoundCheck },
  { key: "completedCount", label: "Completed", icon: CheckCircle2 },
  { key: "cancelledOrRejectedCount", label: "Cancelled / rejected", icon: XCircle },
  { key: "noShowCount", label: "No-show", icon: CircleAlert },
] as const;

export default async function AdminOverviewPage() {
  return (
    <Suspense fallback={<OverviewLoading />}>
      <AdminOverviewContent />
    </Suspense>
  );
}

async function AdminOverviewContent() {
  await connection();
  const data = await getAdminDashboardData();
  const todayInstant = fromZonedTime(
    `${data.todayAD}T12:00:00`,
    CLINIC_TIME_ZONE,
  );
  const todayBS = getBSDate(data.todayAD);

  return (
    <div className="mx-auto grid w-full max-w-7xl gap-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.14em] text-primary">
            Admin workspace
          </p>
          <h1 className="mt-2 text-3xl font-bold sm:text-4xl">Overview</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {formatInTimeZone(todayInstant, CLINIC_TIME_ZONE, "EEEE, d MMMM yyyy")} AD
            {todayBS ? ` · ${todayBS} BS` : ""}
          </p>
        </div>
        <Button asChild>
          <Link href="/admin/appointments">Manage appointments</Link>
        </Button>
      </div>

      <section aria-label="Appointment statistics" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {statisticCards.map((statistic) => {
          const today = "today" in statistic && statistic.today;
          const Icon = statistic.icon;
          return (
            <Card key={statistic.key}>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">
                  {statistic.label}
                </CardTitle>
                <Icon aria-hidden="true" className="size-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <p className="text-3xl font-bold">{data[statistic.key]}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {today ? "Scheduled for today" : "All appointment dates"}
                </p>
              </CardContent>
            </Card>
          );
        })}
      </section>

      <Card>
        <CardHeader>
          <CardTitle>Upcoming appointments</CardTitle>
          <p className="text-sm text-muted-foreground">
            Pending, confirmed, and checked-in appointments, ordered by start time.
          </p>
        </CardHeader>
        <CardContent>
          {data.upcomingAppointments.length === 0 ? (
            <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
              There are no upcoming appointments.
            </p>
          ) : (
            <ul className="divide-y">
              {data.upcomingAppointments.map((appointment) => {
                const appointmentAD = formatInTimeZone(
                  appointment.startAt,
                  CLINIC_TIME_ZONE,
                  "yyyy-MM-dd",
                );
                const appointmentBS = getBSDate(appointmentAD);
                return (
                  <li
                    key={appointment.id}
                    className="flex flex-wrap items-center justify-between gap-4 py-4 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold">{appointment.patient.fullName}</p>
                      <p className="mt-1 text-sm text-muted-foreground">
                        {appointment.service?.name ?? "Service not specified"} ·{" "}
                        {appointment.referenceNumber}
                      </p>
                      <p className="mt-1 text-sm">
                        {formatInTimeZone(
                          appointment.startAt,
                          CLINIC_TIME_ZONE,
                          "EEE, d MMM yyyy · h:mm a",
                        )}{" "}
                        AD
                        {appointmentBS ? ` · ${appointmentBS} BS` : ""}
                      </p>
                    </div>
                    <AppointmentStatusBadge status={appointment.status} />
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function getBSDate(adDate: string): string | null {
  try {
    return toBikramSambatDate(adDate);
  } catch (error) {
    if (error instanceof CalendarDateError) return null;
    throw error;
  }
}

function OverviewLoading() {
  return (
    <div aria-label="Loading dashboard" aria-busy="true" className="grid gap-6">
      <div className="h-16 animate-pulse rounded-lg bg-muted" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {statisticCards.map(({ key }) => (
          <div key={key} className="h-28 animate-pulse rounded-xl bg-muted" />
        ))}
      </div>
      <div className="h-72 animate-pulse rounded-xl bg-muted" />
    </div>
  );
}
