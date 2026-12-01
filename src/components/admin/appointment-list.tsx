"use client";

import { useCallback, useState, useTransition } from "react";
import { formatInTimeZone } from "date-fns-tz";
import {
  APPOINTMENT_STATUSES,
  AppointmentStatus,
  type AppointmentStatus as AppointmentStatusType,
} from "@/lib/appointments/status";
import { AppointmentStatusActions } from "@/components/admin/appointment-status-actions";
import {
  searchAdminAppointmentsAction,
  type AppointmentListFormState,
} from "@/app/(admin)/admin/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { CalendarDateError, toBikramSambatDate } from "@/lib/calendar/bs-ad";
import { CLINIC_TIME_ZONE } from "@/lib/timezone";
import type {
  AppointmentListFilters,
  AppointmentPage,
} from "@/server/appointments/repository";
import { getAllowedAppointmentTransitions } from "@/server/appointments/transitions";

const noFilters: AppointmentListFilters = {};

function formatStatus(status: AppointmentStatusType): string {
  return status.replaceAll("_", " ");
}

function getBsDate(startAt: Date): string | null {
  const adDate = formatInTimeZone(startAt, CLINIC_TIME_ZONE, "yyyy-MM-dd");
  try {
    return toBikramSambatDate(adDate);
  } catch (error) {
    if (error instanceof CalendarDateError) return null;
    throw error;
  }
}

export function AppointmentList({
  initialPage,
}: {
  initialPage: AppointmentPage;
}) {
  const [state, setState] = useState<AppointmentListFormState>({
    page: initialPage,
    filters: noFilters,
  });
  const [filters, setFilters] = useState<AppointmentListFilters>(noFilters);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  const submitPage = useCallback(
    (formData: FormData) => {
      startTransition(async () => {
        const result = await searchAdminAppointmentsAction(formData);
        setError(result.error);
        if (result.page && result.filters) {
          setState({ page: result.page, filters: result.filters });
          setFilters(result.filters);
        }
      });
    },
    [],
  );

  const clearFilters = () => {
    startTransition(async () => {
      const result = await searchAdminAppointmentsAction(new FormData());
      setError(result.error);
      if (result.page && result.filters) {
        setState({ page: result.page, filters: result.filters });
        setFilters(result.filters);
      }
    });
  };

  const updatePageAfterStatusChange = useCallback((page: AppointmentPage) => {
    setState((current) => ({ page, filters: current.filters }));
  }, []);

  return (
    <div className="mx-auto grid w-full max-w-5xl gap-6">
      <div>
        <p className="text-sm font-semibold uppercase tracking-[0.14em] text-primary">
          Admin workspace
        </p>
        <h1 className="mt-2 text-3xl font-bold sm:text-4xl">Appointments</h1>
      </div>

      <Card>
        <CardContent className="pt-6">
          <form
            action={submitPage}
            className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[minmax(12rem,1fr)_10rem_10rem_10rem_auto]"
          >
            <div className="grid gap-2">
              <label htmlFor="appointment-search" className="text-sm font-medium">
                Search
              </label>
              <Input
                id="appointment-search"
                name="search"
                type="search"
                maxLength={120}
                value={filters.search ?? ""}
                onChange={(event) =>
                  setFilters((current) => ({
                    ...current,
                    search: event.target.value,
                  }))
                }
                placeholder="Patient, phone, reference, service"
              />
            </div>
            <div className="grid gap-2">
              <label htmlFor="appointment-status" className="text-sm font-medium">
                Status
              </label>
              <select
                id="appointment-status"
                name="status"
                value={filters.status ?? ""}
                onChange={(event) =>
                  setFilters((current) => ({
                    ...current,
                    status: APPOINTMENT_STATUSES.find(
                      (status) => status === event.target.value,
                    ),
                  }))
                }
                className="h-10 rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="">All statuses</option>
                {APPOINTMENT_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {formatStatus(status)}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid gap-2">
              <label htmlFor="appointment-date-from" className="text-sm font-medium">
                From (AD)
              </label>
              <Input
                id="appointment-date-from"
                name="dateFrom"
                type="date"
                value={filters.dateFrom ?? ""}
                onChange={(event) =>
                  setFilters((current) => ({
                    ...current,
                    dateFrom: event.target.value || undefined,
                  }))
                }
              />
            </div>
            <div className="grid gap-2">
              <label htmlFor="appointment-date-to" className="text-sm font-medium">
                To (AD)
              </label>
              <Input
                id="appointment-date-to"
                name="dateTo"
                type="date"
                value={filters.dateTo ?? ""}
                onChange={(event) =>
                  setFilters((current) => ({
                    ...current,
                    dateTo: event.target.value || undefined,
                  }))
                }
              />
            </div>
            <div className="flex items-end gap-2">
              <Button type="submit" disabled={pending} className="min-h-10">
                {pending ? "Loading..." : "Apply"}
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={pending}
                className="min-h-10"
                onClick={clearFilters}
              >
                Clear
              </Button>
            </div>
          </form>
          <p className="mt-3 text-xs text-muted-foreground">
            Searches are submitted securely and are not added to the page URL.
            Date filters use {CLINIC_TIME_ZONE}.
          </p>
        </CardContent>
      </Card>

      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}

      {state.page.items.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center">
            <h2 className="font-semibold">No appointments found</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Try changing or clearing the search and filters.
            </p>
          </CardContent>
        </Card>
      ) : (
        <section aria-label="Appointments" className="grid gap-4">
          <p className="text-sm text-muted-foreground">
            Showing {state.page.items.length} appointment
            {state.page.items.length === 1 ? "" : "s"} on this page.
          </p>
          {state.page.items.map((appointment) => {
            const allowedTransitions = getAllowedAppointmentTransitions(
              appointment.status,
              appointment.startAt,
            );
            const noShowPending =
              appointment.status === AppointmentStatus.CONFIRMED &&
              !allowedTransitions.includes(AppointmentStatus.NO_SHOW);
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
            const dateBS = getBsDate(appointment.startAt);
            const endDateBS =
              startDateAD === endDateAD
                ? dateBS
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
                  <div className="min-w-0">
                    <CardTitle className="break-all text-base">
                      {appointment.referenceNumber}
                    </CardTitle>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {appointment.patient.fullName} · {appointment.patient.phone}
                    </p>
                  </div>
                  <Badge variant="secondary">{formatStatus(appointment.status)}</Badge>
                </CardHeader>
                <CardContent className="grid gap-5">
                  <dl className="grid gap-3 text-sm sm:grid-cols-2">
                    <div>
                      <dt className="font-medium">Service</dt>
                      <dd className="mt-1 text-muted-foreground">
                        {appointment.service?.name ?? "No service recorded"}
                      </dd>
                    </div>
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
                        {dateBS ?? "Unavailable outside the supported BS range"}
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
                  <div className="border-t border-border pt-4">
                    <h3 className="mb-3 text-sm font-semibold">Status actions</h3>
                    <AppointmentStatusActions
                      appointmentId={appointment.id}
                      expectedStatus={appointment.status}
                      allowedTransitions={allowedTransitions}
                      noShowPending={noShowPending}
                      filters={state.filters}
                      onPageUpdated={updatePageAfterStatusChange}
                    />
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </section>
      )}

      <nav aria-label="Appointment pages" className="flex justify-between gap-3">
        {state.page.previousCursor ? (
          <form action={submitPage}>
            <PageFields
              filters={state.filters}
              cursor={state.page.previousCursor}
              direction="previous"
            />
            <Button type="submit" variant="outline" disabled={pending}>
              Previous
            </Button>
          </form>
        ) : (
          <span />
        )}
        {state.page.nextCursor ? (
          <form action={submitPage}>
            <PageFields
              filters={state.filters}
              cursor={state.page.nextCursor}
              direction="next"
            />
            <Button type="submit" variant="outline" disabled={pending}>
              Next
            </Button>
          </form>
        ) : null}
      </nav>
    </div>
  );
}

function PageFields({
  filters,
  cursor,
  direction,
}: {
  filters: AppointmentListFilters;
  cursor: string;
  direction: "next" | "previous";
}) {
  return (
    <>
      <input type="hidden" name="search" value={filters.search ?? ""} />
      <input type="hidden" name="status" value={filters.status ?? ""} />
      <input type="hidden" name="dateFrom" value={filters.dateFrom ?? ""} />
      <input type="hidden" name="dateTo" value={filters.dateTo ?? ""} />
      <input type="hidden" name="cursor" value={cursor} />
      <input type="hidden" name="direction" value={direction} />
    </>
  );
}

