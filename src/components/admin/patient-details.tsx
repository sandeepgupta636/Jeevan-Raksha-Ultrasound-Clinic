"use client";

import Link from "next/link";
import { useCallback, useState, useTransition } from "react";
import { formatInTimeZone } from "date-fns-tz";
import {
  searchAdminPatientHistoryAction,
  type PatientHistoryActionResult,
} from "@/app/(admin)/admin/patients/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  CalendarDateError,
  toBikramSambatDate,
} from "@/lib/calendar/bs-ad";
import { CLINIC_TIME_ZONE } from "@/lib/timezone";
import type {
  PatientAppointmentPage,
  PatientDetails as PatientDetailsType,
} from "@/server/patients/repository";

function getBsDate(instant: Date): string | null {
  const adDate = formatInTimeZone(instant, CLINIC_TIME_ZONE, "yyyy-MM-dd");
  try {
    return toBikramSambatDate(adDate);
  } catch (error) {
    if (error instanceof CalendarDateError) return null;
    throw error;
  }
}

function formatStatus(status: string): string {
  return status.replaceAll("_", " ");
}

export function PatientDetails({
  patient,
  initialHistory,
}: {
  patient: PatientDetailsType;
  initialHistory: PatientAppointmentPage;
}) {
  const [history, setHistory] = useState(initialHistory);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  const submitPage = useCallback((formData: FormData) => {
    startTransition(async () => {
      const result: PatientHistoryActionResult =
        await searchAdminPatientHistoryAction(formData);
      setError(result.error);
      if (result.page) setHistory(result.page);
    });
  }, []);

  return (
    <div className="mx-auto grid w-full max-w-5xl gap-6">
      <div>
        <Link
          href="/admin/patients"
          className="text-sm font-medium text-primary underline-offset-4 hover:underline"
        >
          Back to patients
        </Link>
        <p className="mt-4 text-sm font-semibold uppercase tracking-[0.14em] text-primary">
          Patient record
        </p>
        <h1 className="mt-2 break-words text-3xl font-bold sm:text-4xl">
          {patient.fullName}
        </h1>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Patient details</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-4 text-sm sm:grid-cols-2">
            <div>
              <dt className="font-medium">Phone</dt>
              <dd className="mt-1 break-all text-muted-foreground">
                {patient.phone}
              </dd>
            </div>
            <div>
              <dt className="font-medium">Address</dt>
              <dd className="mt-1 break-words text-muted-foreground">
                {patient.address ?? "Not provided"}
              </dd>
            </div>
            <div>
              <dt className="font-medium">Email</dt>
              <dd className="mt-1 break-all text-muted-foreground">
                {patient.email ?? "Not provided"}
              </dd>
            </div>
            <div>
              <dt className="font-medium">Patient record created (AD)</dt>
              <dd className="mt-1 text-muted-foreground">
                {formatInTimeZone(
                  patient.createdAt,
                  CLINIC_TIME_ZONE,
                  "d MMM yyyy",
                )}{" "}
                ({CLINIC_TIME_ZONE})
              </dd>
            </div>
          </dl>
        </CardContent>
      </Card>

      <section aria-labelledby="appointment-history-heading" className="grid gap-4">
        <div>
          <h2
            id="appointment-history-heading"
            className="text-xl font-semibold"
          >
            Appointment history
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Newest scheduled appointments first.
          </p>
        </div>

        {error ? (
          <p role="alert" className="rounded-xl border border-destructive/40 p-4 text-sm">
            {error}
          </p>
        ) : null}
        {pending ? (
          <p role="status" className="text-sm text-muted-foreground">
            Loading appointment history…
          </p>
        ) : null}

        {history.items.length === 0 ? (
          <Card>
            <CardContent className="py-10 text-center">
              <h3 className="font-semibold">No appointments yet</h3>
              <p className="mt-2 text-sm text-muted-foreground">
                Appointments for this patient will appear here.
              </p>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-3">
            {history.items.map((appointment) => {
              const startDateAD = formatInTimeZone(
                appointment.startAt,
                CLINIC_TIME_ZONE,
                "EEE, d MMM yyyy",
              );
              const endDateAD = formatInTimeZone(
                appointment.endAt,
                CLINIC_TIME_ZONE,
                "EEE, d MMM yyyy",
              );
              const startDateBS = getBsDate(appointment.startAt);
              const endDateBS =
                startDateAD === endDateAD
                  ? startDateBS
                  : getBsDate(appointment.endAt);
              const startTime = formatInTimeZone(
                appointment.startAt,
                CLINIC_TIME_ZONE,
                "h:mm a",
              );
              const endTime = formatInTimeZone(
                appointment.endAt,
                CLINIC_TIME_ZONE,
                "h:mm a",
              );

              return (
                <Card key={appointment.id}>
                  <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
                    <CardTitle className="text-base">
                      {appointment.service?.name ?? "No service recorded"}
                    </CardTitle>
                    <Badge variant="secondary">
                      {formatStatus(appointment.status)}
                    </Badge>
                  </CardHeader>
                  <CardContent>
                    <dl className="grid gap-4 text-sm sm:grid-cols-2">
                      <div>
                        <dt className="font-medium">Date and time (AD)</dt>
                        <dd className="mt-1 text-muted-foreground">
                          {startDateAD} {startTime} – {endDateAD} {endTime} (
                          {CLINIC_TIME_ZONE})
                        </dd>
                      </div>
                      <div>
                        <dt className="font-medium">Date (BS)</dt>
                        <dd className="mt-1 text-muted-foreground">
                          {startDateBS ??
                            "Unavailable outside the supported BS range"}
                          {startDateAD !== endDateAD
                            ? ` – ${endDateBS ?? "Unavailable outside the supported BS range"}`
                            : null}{" "}
                          · {startTime}–{endTime}
                        </dd>
                      </div>
                      <div>
                        <dt className="font-medium">Duration</dt>
                        <dd className="mt-1 text-muted-foreground">
                          {appointment.durationMinutes} minutes
                        </dd>
                      </div>
                      <div className="sm:col-span-2">
                        <dt className="font-medium">
                          Scan needed / reason for visit
                        </dt>
                        <dd className="mt-1 whitespace-pre-wrap break-words text-muted-foreground">
                          {appointment.patientNote ?? "Not provided"}
                        </dd>
                      </div>
                    </dl>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}

        <nav
          aria-label="Appointment history pages"
          className="flex justify-between gap-3"
        >
          {history.previousCursor ? (
            <form action={submitPage}>
              <PageFields
                patientId={patient.id}
                cursor={history.previousCursor}
                direction="previous"
              />
              <Button type="submit" variant="outline" disabled={pending}>
                Previous
              </Button>
            </form>
          ) : (
            <span />
          )}
          {history.nextCursor ? (
            <form action={submitPage}>
              <PageFields
                patientId={patient.id}
                cursor={history.nextCursor}
                direction="next"
              />
              <Button type="submit" variant="outline" disabled={pending}>
                Next
              </Button>
            </form>
          ) : null}
        </nav>
      </section>
    </div>
  );
}

function PageFields({
  patientId,
  cursor,
  direction,
}: {
  patientId: string;
  cursor: string;
  direction: "next" | "previous";
}) {
  return (
    <>
      <input type="hidden" name="patientId" value={patientId} />
      <input type="hidden" name="limit" value={25} />
      <input type="hidden" name="cursor" value={cursor} />
      <input type="hidden" name="direction" value={direction} />
    </>
  );
}
