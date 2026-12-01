"use client";

import NepaliDate from "nepali-date-converter";
import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { ArrowLeft, ArrowRight, Settings2 } from "lucide-react";
import { loadAdminAvailabilityAction } from "@/app/(admin)/admin/availability/actions";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CLINIC_TIME_ZONE } from "@/lib/timezone";
import { toBikramSambatDate } from "@/lib/calendar/bs-ad";
import type { getAdminAvailabilityPreview } from "@/server/booking/availability";
import { formatInTimeZone } from "date-fns-tz";

type PreviewData = Awaited<ReturnType<typeof getAdminAvailabilityPreview>>;
type CalendarMonth = { year: number; month: number };

function localToday(): string {
  return formatInTimeZone(new Date(), CLINIC_TIME_ZONE, "yyyy-MM-dd");
}

function bsMonthForAD(date: string): CalendarMonth {
  const bs = toBikramSambatDate(date).split("-").map(Number);
  return { year: bs[0], month: bs[1] - 1 };
}

export function AvailabilityPreview({ initialData }: { initialData: PreviewData }) {
  const [data, setData] = useState(initialData);
  const [selectedAD, setSelectedAD] = useState(initialData.dateAD);
  const [month, setMonth] = useState<CalendarMonth>(() => bsMonthForAD(initialData.dateAD));
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  const days = useMemo(() => {
    const cells: Array<{ bsDate: string; adDate: string; day: NepaliDate }> = [];
    try {
      const first = new NepaliDate(month.year, month.month, 1);
      for (let dayNumber = 1; dayNumber <= 32; dayNumber += 1) {
        const day = new NepaliDate(month.year, month.month, dayNumber);
        if (day.getYear() !== month.year || day.getMonth() !== month.month) break;
        const bsDate = `${day.getYear()}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}`;
        const ad = day.getAD();
        const adDate = `${ad.year}-${String(ad.month + 1).padStart(2, "0")}-${String(ad.date).padStart(2, "0")}`;
        cells.push({ bsDate, adDate, day });
      }
      return { first, cells };
    } catch {
      return null;
    }
  }, [month]);

  function loadDate(date: string) {
    setSelectedAD(date);
    setError("");
    startTransition(async () => {
      const result = await loadAdminAvailabilityAction(date);
      if (!result.data) {
        setError(result.error ?? "Availability could not be loaded.");
        return;
      }
      setData(result.data);
    });
  }

  function moveMonth(amount: number) {
    try {
      const changed = new NepaliDate(month.year, month.month + amount, 1);
      setMonth({ year: changed.getYear(), month: changed.getMonth() });
      setError("");
    } catch {
      setError("That BS month is outside the calendar library’s supported range.");
    }
  }

  function goToToday() {
    const today = localToday();
    try {
      setMonth(bsMonthForAD(today));
      loadDate(today);
    } catch {
      setError("Today is outside the calendar library’s supported range.");
    }
  }

  const currentData = data.dateAD === selectedAD ? data : null;
  const selectedBS = (() => {
    try { return toBikramSambatDate(selectedAD); } catch { return null; }
  })();
  const availableCount = currentData?.slots.filter((slot) => slot.state === "available").length ?? 0;
  const reservedCount = currentData?.slots.filter((slot) => slot.state === "reserved").length ?? 0;
  const blockedSlotCount = currentData?.slots.filter((slot) => slot.state === "blocked").length ?? 0;

  return (
    <div className="mx-auto grid w-full max-w-7xl gap-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.14em] text-primary">Admin workspace</p>
          <h1 className="mt-2 text-3xl font-bold sm:text-4xl">Availability</h1>
          <p className="mt-2 text-sm text-muted-foreground">Read-only slot preview in {CLINIC_TIME_ZONE}.</p>
        </div>
        <Button asChild variant="outline">
          <Link href="/admin/settings"><Settings2 aria-hidden="true" className="mr-2 size-4" />Edit clinic settings</Link>
        </Button>
      </header>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(19rem,0.8fr)_minmax(0,1.2fr)]">
        <Card>
          <CardHeader>
            <CardTitle>Nepali calendar</CardTitle>
            <CardDescription>Choose a date to preview its generated appointment slots.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="mb-4 flex items-center justify-between gap-2">
              <Button type="button" size="icon" variant="outline" aria-label="Previous BS month" onClick={() => moveMonth(-1)} disabled={pending}><ArrowLeft aria-hidden="true" /></Button>
              <h2 className="text-center font-semibold" aria-live="polite">{days?.first.format("MMMM YYYY", "np")}</h2>
              <Button type="button" size="icon" variant="outline" aria-label="Next BS month" onClick={() => moveMonth(1)} disabled={pending}><ArrowRight aria-hidden="true" /></Button>
              <Button type="button" variant="outline" onClick={goToToday} disabled={pending}>Today</Button>
            </div>
            {days ? (
              <div className="grid grid-cols-7 gap-1" aria-label="Bikram Sambat calendar">
                {Array.from({ length: 7 }, (_, index) => {
                  const weekday = new NepaliDate(month.year, month.month, index + 1).format("ddd", "np");
                  return <span key={index} className="py-2 text-center text-xs font-medium text-muted-foreground">{weekday}</span>;
                })}
                {Array.from({ length: days.first.getDay() }, (_, index) => <span key={`empty-${index}`} aria-hidden="true" />)}
                {days.cells.map(({ bsDate, adDate, day }) => (
                  <button
                    key={bsDate}
                    type="button"
                    aria-pressed={selectedAD === adDate}
                    aria-label={`${day.format("ddd DD MMMM YYYY", "np")}; AD ${adDate}`}
                    onClick={() => loadDate(adDate)}
                    disabled={pending}
                    className={`min-h-14 rounded-lg border px-1 py-1 text-center hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${selectedAD === adDate ? "border-primary bg-primary/10 ring-1 ring-primary" : "border-transparent"}`}
                  >
                    <span className="block text-sm font-semibold">{day.format("D", "np")}</span>
                    <span className="block text-[0.65rem] text-muted-foreground">AD {Number(adDate.slice(-2))}</span>
                  </button>
                ))}
              </div>
            ) : <p role="status" className="text-sm text-muted-foreground">This month is outside the supported BS calendar range.</p>}
          </CardContent>
        </Card>

        <div className="grid gap-6" aria-busy={pending}>
          <Card>
            <CardHeader>
              <CardTitle>Selected date</CardTitle>
              <CardDescription>{selectedBS ? `BS ${selectedBS} · AD ${selectedAD}` : `AD ${selectedAD} · BS date unavailable`}</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4">
              {error && <p role="alert" className="rounded-lg border border-destructive/40 p-3 text-sm text-destructive">{error}</p>}
              {pending && <p role="status" className="text-sm text-muted-foreground">Loading slot preview…</p>}
              {currentData && <>
                {!currentData.bookingEnabled && <p role="status" className="rounded-lg border border-amber-500/40 bg-amber-50 p-3 text-sm text-amber-950 dark:bg-amber-950 dark:text-amber-100">Public booking is disabled. This is a schedule preview only.</p>}
                <dl className="grid gap-3 rounded-xl bg-secondary/50 p-4 text-sm sm:grid-cols-2">
                  <div><dt className="text-muted-foreground">Clinic hours</dt><dd className="mt-1 font-medium">{currentData.isOpen ? `${currentData.openingTime}–${currentData.closingTime}` : "Closed"}</dd></div>
                  <div><dt className="text-muted-foreground">Appointment interval</dt><dd className="mt-1 font-medium">{currentData.durationMinutes} minutes</dd></div>
                  <div><dt className="text-muted-foreground">Timezone</dt><dd className="mt-1 font-medium">{currentData.timezone}</dd></div>
                  <div><dt className="text-muted-foreground">Slots</dt><dd className="mt-1 font-medium">{availableCount} available · {reservedCount} reserved</dd></div>
                </dl>
                {!currentData.withinPublicBookingWindow && <p role="status" className="rounded-lg border border-dashed p-5 text-center text-sm">This date is outside the public booking window. No public appointment slots are generated.</p>}
                {currentData.withinPublicBookingWindow && !currentData.isOpen ? <p role="status" className="rounded-lg border border-dashed p-5 text-center text-sm">This is a closed day. No appointment slots are generated.</p> : currentData.withinPublicBookingWindow ? <>
                  <div className="flex flex-wrap gap-2 text-xs">
                    <CountBadge label="Available" count={availableCount} tone="green" />
                    <CountBadge label="Reserved" count={reservedCount} tone="blue" />
                    <CountBadge label="Blocked" count={blockedSlotCount} tone="amber" />
                  </div>
                  {currentData.slots.length ? <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                    {currentData.slots.map((slot) => <div key={slot.startAt} className={`rounded-lg border p-3 ${slot.state === "available" ? "border-emerald-500/40 bg-emerald-50 text-emerald-950 dark:bg-emerald-950 dark:text-emerald-100" : slot.state === "reserved" ? "border-blue-500/40 bg-blue-50 text-blue-950 dark:bg-blue-950 dark:text-blue-100" : "border-amber-500/40 bg-amber-50 text-amber-950 dark:bg-amber-950 dark:text-amber-100"}`}>
                      <p className="font-semibold">{slot.localTime}–{formatInTimeZone(new Date(slot.endAt), CLINIC_TIME_ZONE, "HH:mm")}</p>
                      <p className="mt-1 text-xs capitalize">{slot.state === "blocked" ? "Blocked time" : slot.state === "reserved" ? "Reserved appointment" : "Available"}</p>
                    </div>)}
                  </div> : <p role="status" className="rounded-lg border border-dashed p-5 text-center text-sm">No slots can be generated within the current hours, interval, lead-time, and booking horizon.</p>}
                </> : null}
                <section aria-labelledby="blocked-periods-heading" className="border-t pt-4">
                  <h3 id="blocked-periods-heading" className="font-semibold">Blocked periods</h3>
                  {currentData.blockedPeriods.length ? <ul className="mt-2 grid gap-1 text-sm text-muted-foreground">{currentData.blockedPeriods.map((period) => <li key={period.startAt}>{formatInTimeZone(new Date(period.startAt), CLINIC_TIME_ZONE, "EEE, d MMM h:mm a")}–{formatInTimeZone(new Date(period.endAt), CLINIC_TIME_ZONE, "EEE, d MMM h:mm a")}</li>)}</ul> : <p className="mt-1 text-sm text-muted-foreground">No blocked periods on this date.</p>}
                </section>
              </>}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

function CountBadge({ label, count, tone }: { label: string; count: number; tone: "green" | "blue" | "amber" }) {
  const colors = {
    green: "border-emerald-500/40 bg-emerald-50 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-100",
    blue: "border-blue-500/40 bg-blue-50 text-blue-900 dark:bg-blue-950 dark:text-blue-100",
    amber: "border-amber-500/40 bg-amber-50 text-amber-900 dark:bg-amber-950 dark:text-amber-100",
  };
  return <span className={`rounded-full border px-3 py-1 font-medium ${colors[tone]}`}>{label}: {count}</span>;
}
