"use client";

import NepaliDate from "nepali-date-converter";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { CalendarDays, Check, ChevronLeft, ChevronRight, Clock3, LoaderCircle, UserRound, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { publicBookingPatientInputSchema } from "@/server/patients/schemas";
import { bookingScanReasonSchema } from "@/server/booking/schemas";

type Slot = { startAt: string; endAt: string; localTime: string };
type Availability = { dateAD: string; dateBS: string; durationMinutes: number; slots: Slot[] };
const weekdayNames = ["आइतबार", "सोमबार", "मंगलबार", "बुधबार", "बिहिबार", "शुक्रबार", "शनिबार"];

export function BookingForm() {
  const router = useRouter();
  const idempotencyKey = useRef<string | null>(null);
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(1);
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [reason, setReason] = useState("");
  const [bsDate, setBsDate] = useState("");
  const [month, setMonth] = useState<{ year: number; month: number } | null>(null);
  const [availability, setAvailability] = useState<Availability | null>(null);
  const [selected, setSelected] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const allowedDates = (() => {
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kathmandu", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
    const [y, m, d] = today.split("-").map(Number);
    return [1, 2].map((offset) => {
      const date = new Date(Date.UTC(y, m - 1, d + offset));
      const ad = date.toISOString().slice(0, 10);
      const bs = NepaliDate.fromAD(new Date(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())).getBS();
      return { ad, bs: `${bs.year}-${String(bs.month + 1).padStart(2, "0")}-${String(bs.date).padStart(2, "0")}` };
    });
  })();

  useEffect(() => {
    const show = () => { setOpen(true); setStep(1); setError(""); };
    window.addEventListener("open-booking", show);
    return () => window.removeEventListener("open-booking", show);
  }, []);

  useEffect(() => {
    if (!open || !bsDate) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true); setError(""); setAvailability(null); setSelected("");
      try {
        const query = new URLSearchParams({ calendarSystem: "BS", date: bsDate });
        const response = await fetch(`/api/availability?${query}`, { cache: "no-store", signal: controller.signal });
        const result = await response.json() as Availability & { error?: string };
        if (!response.ok) setError(result.error === "booking_unavailable" ? "Online booking is not available right now." : "Availability could not be loaded. Please try again.");
        else setAvailability(result);
      } catch { if (!controller.signal.aborted) setError("Availability could not be loaded. Check your connection and try again."); }
      finally { if (!controller.signal.aborted) setLoading(false); }
    }, 150);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [open, bsDate]);

  const calendar = useMemo(() => {
    if (!month) return null;
    const first = new NepaliDate(month.year, month.month, 1);
    const days = [];
    for (let day = 1; day <= 32; day++) {
      const item = new NepaliDate(month.year, month.month, day);
      if (item.getMonth() !== month.month || item.getYear() !== month.year) break;
      days.push(item);
    }
    return { first, days };
  }, [month]);

  function openCalendar() {
    const target = new NepaliDate(allowedDates[0].bs);
    setMonth({ year: target.getYear(), month: target.getMonth() });
    setBsDate(""); setAvailability(null); setSelected("");
  }

  function changeMonth(delta: number) {
    if (!month) return;
    const next = new NepaliDate(month.year, month.month + delta, 1);
    setMonth({ year: next.getYear(), month: next.getMonth() });
  }

  function submitDetails(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError("");
    const patient = publicBookingPatientInputSchema.safeParse({ fullName, phone, address });
    const validReason = bookingScanReasonSchema.safeParse(reason);
    if (!patient.success || !validReason.success) { setError("Enter a valid name, phone number, address, and reason for visit."); return; }
    setStep(2); openCalendar();
  }

  async function submitBooking(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const slot = availability?.slots.find((item) => item.startAt === selected);
    if (!slot || !bsDate) { setError("Choose an available date and time."); return; }
    setSubmitting(true); setError(""); idempotencyKey.current ??= crypto.randomUUID();
    try {
      const response = await fetch("/api/appointments", { method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": idempotencyKey.current }, body: JSON.stringify({ patient: { fullName, phone, address }, scanReason: reason, calendarSystem: "BS", date: bsDate, time: slot.localTime }) });
      const result = await response.json() as { referenceNumber?: string; error?: string };
      if (!response.ok || !result.referenceNumber) {
        if (result.error === "slot_unavailable") { setError("That time is no longer available. Choose another time."); setBsDate(""); setStep(2); }
        else setError(result.error === "rate_limited" ? "Too many requests. Please wait and try again." : "The request could not be submitted. Please try again.");
        return;
      }
      setOpen(false);
      router.push(`/booking/success?reference=${encodeURIComponent(result.referenceNumber)}`);
    } catch { setError("The request could not be submitted. Check your connection and retry."); }
    finally { setSubmitting(false); }
  }

  return <>
    {open && <div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-5" onMouseDown={(event) => { if (event.target === event.currentTarget) setOpen(false); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="booking-form-heading" className="max-h-[96dvh] w-full overflow-y-auto rounded-t-3xl border border-border bg-card p-5 shadow-2xl sm:max-w-2xl sm:rounded-3xl sm:p-8">
        <div className="flex items-start justify-between gap-4">
          <div><p className="text-sm font-semibold uppercase tracking-[0.14em] text-primary">Appointment request</p><h2 id="booking-form-heading" className="mt-2 text-2xl font-semibold">{step === 1 ? "Your details" : step === 2 ? "Choose a date and time" : "Review request"}</h2></div>
          <button type="button" aria-label="Close booking" className="grid size-10 shrink-0 place-items-center rounded-full hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" onClick={() => setOpen(false)}><X aria-hidden="true" /></button>
        </div>
        <p className="mt-2 text-sm text-muted-foreground" aria-label={`Step ${step} of 3`}>Step {step} of 3</p>
        <div className="mt-4 h-2 overflow-hidden rounded-full bg-secondary"><div className="h-full bg-primary transition-[width] motion-reduce:transition-none" style={{ width: `${step * 100 / 3}%` }} /></div>
        <form className="mt-6 space-y-6" onSubmit={step === 1 ? submitDetails : step === 2 ? (e) => { e.preventDefault(); if (!selected) setError("Choose an available time before continuing."); else setStep(3); } : submitBooking}>
          {step === 1 && <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-medium sm:col-span-2">Full name<Input required autoComplete="name" maxLength={160} value={fullName} onChange={(e) => setFullName(e.target.value)} className="mt-2 h-11" /></label>
            <label className="text-sm font-medium">Phone number<Input required type="tel" autoComplete="tel" maxLength={32} value={phone} onChange={(e) => setPhone(e.target.value)} className="mt-2 h-11" /></label>
            <label className="text-sm font-medium">Address<Input required autoComplete="street-address" maxLength={500} value={address} onChange={(e) => setAddress(e.target.value)} className="mt-2 h-11" /></label>
            <label className="text-sm font-medium sm:col-span-2">Reason for visit / Scan needed<textarea required maxLength={2000} rows={3} value={reason} onChange={(e) => setReason(e.target.value)} className="mt-2 w-full rounded-md border border-input bg-background px-3 py-2 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" /></label>
          </div>}
          {step === 2 && <div className="space-y-5">
            <p className="text-sm text-muted-foreground">Select one of the next two days. Dates and availability use Asia/Kathmandu.</p>
            {calendar && <div className="rounded-2xl border border-border bg-background p-4 sm:p-5">
              <div className="mb-4 flex items-center justify-between"><button type="button" aria-label="Previous Nepali month" onClick={() => changeMonth(-1)} className="grid size-10 place-items-center rounded-full hover:bg-secondary"><ChevronLeft /></button><h3 className="font-semibold">{calendar.first.format("MMMM YYYY", "np")}</h3><button type="button" aria-label="Next Nepali month" onClick={() => changeMonth(1)} className="grid size-10 place-items-center rounded-full hover:bg-secondary"><ChevronRight /></button></div>
              <div className="grid grid-cols-7 text-center">{weekdayNames.map((name) => <span key={name} className="py-2 text-xs font-medium text-muted-foreground">{name}</span>)}{Array.from({ length: calendar.first.getDay() }, (_, i) => <span key={`blank-${i}`} />)}{calendar.days.map((day) => { const value = `${day.getYear()}-${String(day.getMonth()+1).padStart(2,"0")}-${String(day.getDate()).padStart(2,"0")}`; const enabled = allowedDates.some((item) => item.bs === value); return <button key={value} type="button" disabled={!enabled} aria-pressed={bsDate === value} aria-label={day.format("ddd DD MMMM YYYY", "np")} onClick={() => { setBsDate(value); setSelected(""); setAvailability(null); }} className={`mx-auto my-1 grid size-10 place-items-center rounded-full text-sm ${enabled ? "font-bold text-primary hover:bg-primary/10" : "text-muted-foreground/40"} ${bsDate === value ? "bg-primary text-primary-foreground" : ""}`}>{new Intl.NumberFormat("ne-NP").format(day.getDate())}</button>; })}</div>
              <p className="mt-3 text-center text-xs text-muted-foreground">Only the next two days are selectable.</p>
            </div>}
            {loading && <p role="status" className="inline-flex items-center gap-2 text-sm"><LoaderCircle className="size-4 animate-spin" />Checking available times…</p>}
            {availability && <><p className="rounded-xl bg-secondary/60 p-3 text-sm">AD {availability.dateAD} · BS {availability.dateBS} · {availability.durationMinutes} minutes</p>{availability.slots.length ? <fieldset><legend className="text-sm font-semibold">Available times</legend><div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">{availability.slots.map((slot) => <label key={slot.startAt}><input className="peer sr-only" type="radio" name="time" checked={selected === slot.startAt} onChange={() => setSelected(slot.startAt)} /><span className="flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border px-2 text-sm peer-checked:border-primary peer-checked:bg-primary peer-checked:text-primary-foreground peer-focus-visible:ring-2"><Clock3 className="size-4" />{slot.localTime}</span></label>)}</div></fieldset> : <p role="status" className="text-sm">No times are available on this date.</p>}</>}
          </div>}
          {step === 3 && availability && <div className="space-y-4"><div className="rounded-2xl border p-4"><h3 className="font-semibold">Appointment details</h3><p className="mt-2 text-sm">BS {availability.dateBS} · AD {availability.dateAD}</p><p className="text-sm">{availability.slots.find((slot) => slot.startAt === selected)?.localTime} · {availability.durationMinutes} minutes · Asia/Kathmandu</p></div><div className="rounded-2xl border p-4"><h3 className="font-semibold">Patient details</h3><p className="mt-2 text-sm">{fullName}</p><p className="text-sm">{phone}</p><p className="text-sm">{address}</p><p className="mt-2 whitespace-pre-wrap text-sm">{reason}</p></div><p className="rounded-xl bg-secondary/60 p-4 text-sm leading-6">This request will remain pending until the doctor reviews and approves it. Submitting does not confirm an appointment.</p></div>}
          {error && <p role="alert" className="rounded-xl border border-destructive/40 bg-destructive/5 p-4 text-sm">{error}</p>}
          <div className="flex justify-between gap-3 border-t border-border pt-5">{step > 1 ? <Button type="button" variant="outline" onClick={() => { setError(""); setStep(step - 1); }}>Back</Button> : <span />}
            <Button type="submit" disabled={submitting || (step === 2 && loading)}>{submitting ? <><LoaderCircle className="size-4 animate-spin" />Submitting…</> : step === 1 ? <><UserRound />Continue</> : step === 2 ? <><CalendarDays />Review request</> : <><Check />Submit booking request</>}</Button>
          </div>
        </form>
      </section>
    </div>}
  </>;
}

export function openBookingDialog() { window.dispatchEvent(new Event("open-booking")); }
