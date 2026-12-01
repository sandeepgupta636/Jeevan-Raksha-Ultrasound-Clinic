"use client";

import { useMemo, useState, useTransition, type FormEvent } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, CalendarDays } from "lucide-react";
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
  toGregorianDate,
} from "@/lib/calendar/bs-ad";
import { CLINIC_TIME_ZONE } from "@/lib/timezone";
import type { AdminCalendarData } from "@/server/appointments/dashboard";
import type { AdminCalendarQuery } from "@/server/appointments/calendar-schemas";
import { loadAdminCalendarAction } from "@/app/(admin)/admin/calendar/actions";
import { formatInTimeZone, fromZonedTime } from "date-fns-tz";
import { cn } from "@/lib/utils";

type CalendarView = AdminCalendarQuery["view"];

const viewOptions: { value: CalendarView; label: string }[] = [
  { value: "month", label: "Month" },
  { value: "week", label: "Week" },
  { value: "day", label: "Day" },
];

export function AdminCalendar({
  initialData,
}: {
  initialData: AdminCalendarData;
}) {
  const [data, setData] = useState(initialData);
  const [selectedDate, setSelectedDate] = useState(initialData.date);
  const [view, setView] = useState<CalendarView>(initialData.view);
  const [adInput, setAdInput] = useState(initialData.date);
  const [bsInput, setBsInput] = useState(initialData.selectedDateBS ?? "");
  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();

  const days = useMemo(
    () => getDatesBetween(data.rangeStart, data.rangeEnd),
    [data.rangeEnd, data.rangeStart],
  );
  const appointmentCountsByDate = useMemo(() => {
    const grouped = new Map<string, number>();
    for (const appointment of data.calendarAppointments) {
      const localDate = formatInTimeZone(
        appointment.startAt,
        CLINIC_TIME_ZONE,
        "yyyy-MM-dd",
      );
      grouped.set(localDate, (grouped.get(localDate) ?? 0) + 1);
    }
    return grouped;
  }, [data.calendarAppointments]);
  const selectedAppointments = data.selectedAppointments;
  const selectedBS = getBSDate(selectedDate);

  function loadCalendar(date: string, nextView: CalendarView) {
    setError("");
    startTransition(async () => {
      const result = await loadAdminCalendarAction(date, nextView);
      if (!result.data) {
        setError(result.error ?? "Unable to load calendar data.");
        return;
      }
      setData(result.data);
      setSelectedDate(result.data.date);
      setView(result.data.view);
      setAdInput(result.data.date);
      setBsInput(result.data.selectedDateBS ?? "");
    });
  }

  function selectVisibleDate(date: string) {
    loadCalendar(date, view);
  }

  function submitADDate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    loadCalendar(adInput, view);
  }

  function submitBSDate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      loadCalendar(toGregorianDate(bsInput, "BS"), view);
    } catch (conversionError) {
      if (!(conversionError instanceof CalendarDateError)) throw conversionError;
      setError("Enter a valid BS date within the supported calendar range.");
    }
  }

  const title = getViewTitle(selectedDate, view, data.rangeStart);

  return (
    <div className="grid gap-5">
      <Card>
        <CardContent className="grid gap-5 p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label={`Previous ${view}`}
                disabled={isPending}
                onClick={() => loadCalendar(shiftDate(selectedDate, view, -1), view)}
              >
                <ArrowLeft aria-hidden="true" />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label={`Next ${view}`}
                disabled={isPending}
                onClick={() => loadCalendar(shiftDate(selectedDate, view, 1), view)}
              >
                <ArrowRight aria-hidden="true" />
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={isPending}
                onClick={() =>
                  loadCalendar(
                    formatInTimeZone(new Date(), CLINIC_TIME_ZONE, "yyyy-MM-dd"),
                    view,
                  )
                }
              >
                Today
              </Button>
            </div>
            <h2 className="text-lg font-semibold" aria-live="polite">
              {title}
              {selectedBS ? (
                <span className="ml-2 text-sm font-normal text-muted-foreground">
                  {selectedBS} BS
                </span>
              ) : null}
            </h2>
            <div
              className="flex rounded-lg border p-1"
              role="group"
              aria-label="Calendar view"
            >
              {viewOptions.map((option) => (
                <Button
                  key={option.value}
                  type="button"
                  size="sm"
                  variant={view === option.value ? "default" : "ghost"}
                  aria-pressed={view === option.value}
                  disabled={isPending}
                  onClick={() => loadCalendar(selectedDate, option.value)}
                >
                  {option.label}
                </Button>
              ))}
            </div>
          </div>

          <div className="grid gap-4 border-t pt-4 md:grid-cols-2">
            <form onSubmit={submitADDate} className="flex flex-wrap items-end gap-2">
              <label className="grid flex-1 gap-1 text-sm font-medium">
                Gregorian date (AD)
                <input
                  type="date"
                  required
                  value={adInput}
                  onChange={(event) => setAdInput(event.currentTarget.value)}
                  className="h-10 min-w-40 rounded-md border bg-background px-3"
                />
              </label>
              <Button type="submit" variant="outline" disabled={isPending}>
                Go to AD
              </Button>
            </form>
            <form onSubmit={submitBSDate} className="flex flex-wrap items-end gap-2">
              <label className="grid flex-1 gap-1 text-sm font-medium">
                Bikram Sambat date (BS)
                <input
                  type="text"
                  inputMode="numeric"
                  placeholder="YYYY-MM-DD"
                  pattern="\d{4}-\d{2}-\d{2}"
                  value={bsInput}
                  onChange={(event) => setBsInput(event.currentTarget.value)}
                  className="h-10 min-w-40 rounded-md border bg-background px-3"
                  aria-describedby="bs-date-help"
                />
              </label>
              <Button type="submit" variant="outline" disabled={isPending}>
                Go to BS
              </Button>
              <span id="bs-date-help" className="sr-only">
                Enter a date using year-month-day format.
              </span>
            </form>
          </div>
          {error ? (
            <p role="alert" className="text-sm font-medium text-destructive">
              {error}
            </p>
          ) : null}
          {isPending ? (
            <p role="status" className="text-sm text-muted-foreground">
              Updating calendar…
            </p>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle>{view === "day" ? "Selected day" : "Calendar dates"}</CardTitle>
            <p className="mt-1 text-sm text-muted-foreground">
              Appointment times are shown in Asia/Kathmandu.
            </p>
          </div>
          <Button asChild variant="outline" size="sm">
            <Link href="/admin/appointments">Open appointment manager</Link>
          </Button>
        </CardHeader>
        <CardContent>
          {view === "month" ? (
            <div className="overflow-x-auto">
              <div className="min-w-[42rem]">
                <div className="grid grid-cols-7 border-b text-center text-xs font-semibold text-muted-foreground">
                  {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => (
                    <div key={day} className="px-2 py-3">{day}</div>
                  ))}
                </div>
                <div className="grid grid-cols-7">
                  {days.map((date) => (
                    <DateCell
                      key={date}
                      date={date}
                      selected={selectedDate === date}
                      inCurrentMonth={date.slice(0, 7) === selectedDate.slice(0, 7)}
                      count={appointmentCountsByDate.get(date) ?? 0}
                      onSelect={selectVisibleDate}
                    />
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div
              className={cn(
                "grid gap-3",
                view === "week" && "overflow-x-auto md:grid-cols-7",
              )}
            >
              {days.map((date) => (
                <DateCell
                  key={date}
                  date={date}
                  selected={selectedDate === date}
                  inCurrentMonth
                  count={appointmentCountsByDate.get(date) ?? 0}
                  onSelect={selectVisibleDate}
                  compact={view === "week"}
                />
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>
            Appointments on {selectedDate} AD
            {selectedBS ? ` · ${selectedBS} BS` : ""}
          </CardTitle>
          <p className="text-sm text-muted-foreground">
            {selectedAppointments.length === 0
              ? "No appointments are scheduled for this date."
              : `${selectedAppointments.length} appointment${selectedAppointments.length === 1 ? "" : "s"}`}
          </p>
        </CardHeader>
        <CardContent>
          {selectedAppointments.length ? (
            <ul className="grid gap-3">
              {selectedAppointments.map((appointment) => {
                const appointmentAD = formatInTimeZone(
                  appointment.startAt,
                  CLINIC_TIME_ZONE,
                  "yyyy-MM-dd",
                );
                const appointmentBS = getBSDate(appointmentAD);
                return (
                  <li
                    key={appointment.id}
                    className="grid gap-3 rounded-lg border p-4 sm:grid-cols-[1fr_auto] sm:items-center"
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
                          "h:mm a",
                        )}
                        {" – "}
                        {formatInTimeZone(
                          appointment.endAt,
                          CLINIC_TIME_ZONE,
                          "h:mm a",
                        )}
                        {" · "}
                        {appointment.durationMinutes} min
                        {appointmentBS ? ` · ${appointmentBS} BS` : " · AD"}
                      </p>
                    </div>
                    <AppointmentStatusBadge status={appointment.status} />
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="grid justify-items-center gap-2 rounded-lg border border-dashed p-8 text-center">
              <CalendarDays aria-hidden="true" className="size-8 text-muted-foreground" />
              <p className="font-medium">No appointments for this date</p>
              <p className="text-sm text-muted-foreground">
                Choose another date or calendar view.
              </p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function DateCell({
  date,
  selected,
  inCurrentMonth,
  count,
  onSelect,
  compact = false,
}: {
  date: string;
  selected: boolean;
  inCurrentMonth: boolean;
  count: number;
  onSelect: (date: string) => void;
  compact?: boolean;
}) {
  const instant = fromZonedTime(`${date}T12:00:00`, CLINIC_TIME_ZONE);
  const dayNumber = formatInTimeZone(instant, CLINIC_TIME_ZONE, "d");
  const dayName = formatInTimeZone(instant, CLINIC_TIME_ZONE, "EEE");
  const bsDate = getBSDate(date);

  return (
    <button
      type="button"
      aria-pressed={selected}
      aria-label={`${formatInTimeZone(instant, CLINIC_TIME_ZONE, "EEEE, d MMMM yyyy")} AD${bsDate ? `, ${bsDate} BS` : ""}; ${count} appointment${count === 1 ? "" : "s"}`}
      onClick={() => onSelect(date)}
      className={cn(
        "min-h-24 border-b border-r p-2 text-left transition-colors hover:bg-muted/70 focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        compact && "min-w-28 rounded-lg border p-3",
        !inCurrentMonth && "text-muted-foreground",
        selected && "bg-primary/10 ring-2 ring-inset ring-primary",
      )}
    >
      <span className="flex items-center justify-between gap-2">
        <span className="font-semibold">
          {compact ? `${dayName} ` : ""}
          {dayNumber}
        </span>
        {count > 0 ? (
          <span className="rounded-full bg-primary px-2 py-0.5 text-xs text-primary-foreground">
            {count}
          </span>
        ) : null}
      </span>
      <span className="mt-1 block text-[0.68rem] leading-4 text-muted-foreground">
        {bsDate ? `BS ${bsDate}` : "BS date unavailable"}
      </span>
      <span className="mt-1 block text-xs text-muted-foreground">
        {count === 0 ? "No appointments" : `${count} appointment${count === 1 ? "" : "s"}`}
      </span>
    </button>
  );
}

function getDatesBetween(start: string, end: string): string[] {
  const result: string[] = [];
  const cursor = dateOnlyToUtc(start);
  const endDate = dateOnlyToUtc(end);
  while (cursor < endDate) {
    result.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return result;
}

function dateOnlyToUtc(value: string): Date {
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(0);
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCFullYear(year, month - 1, day);
  return date;
}

function shiftDate(dateValue: string, view: CalendarView, amount: number): string {
  const date = dateOnlyToUtc(dateValue);
  if (view === "day") {
    date.setUTCDate(date.getUTCDate() + amount);
  } else if (view === "week") {
    date.setUTCDate(date.getUTCDate() + amount * 7);
  } else {
    const day = date.getUTCDate();
    const targetMonth = new Date(
      Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + amount, 1),
    );
    const lastDay = new Date(
      Date.UTC(targetMonth.getUTCFullYear(), targetMonth.getUTCMonth() + 1, 0),
    ).getUTCDate();
    targetMonth.setUTCDate(Math.min(day, lastDay));
    return targetMonth.toISOString().slice(0, 10);
  }
  return date.toISOString().slice(0, 10);
}

function getViewTitle(date: string, view: CalendarView, rangeStart: string): string {
  const instant = fromZonedTime(`${date}T12:00:00`, CLINIC_TIME_ZONE);
  if (view === "month") {
    return formatInTimeZone(instant, CLINIC_TIME_ZONE, "MMMM yyyy");
  }
  if (view === "day") {
    return formatInTimeZone(instant, CLINIC_TIME_ZONE, "EEEE, d MMMM yyyy");
  }
  const end = dateOnlyToUtc(rangeStart);
  end.setUTCDate(end.getUTCDate() + 6);
  const rangeEnd = end.toISOString().slice(0, 10);
  const startInstant = fromZonedTime(`${rangeStart}T12:00:00`, CLINIC_TIME_ZONE);
  const endInstant = fromZonedTime(`${rangeEnd}T12:00:00`, CLINIC_TIME_ZONE);
  const startText = formatInTimeZone(startInstant, CLINIC_TIME_ZONE, "d MMM");
  return `${startText} – ${formatInTimeZone(endInstant, CLINIC_TIME_ZONE, "d MMM yyyy")}`;
}

function getBSDate(date: string): string | null {
  try {
    return toBikramSambatDate(date);
  } catch (error) {
    if (error instanceof CalendarDateError) return null;
    throw error;
  }
}
