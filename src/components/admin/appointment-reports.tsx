"use client";

import { useCallback, useState, useTransition } from "react";
import { searchAppointmentReportAction } from "@/app/(admin)/admin/reports/actions";
import type { AppointmentReportActionResult } from "@/app/(admin)/admin/reports/actions";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { AppointmentReport } from "@/server/reports/repository";

function formatStatus(status: string): string {
  return status.replaceAll("_", " ");
}

export function AppointmentReports({
  initialReport,
}: {
  initialReport: AppointmentReport;
}) {
  const [report, setReport] = useState(initialReport);
  const [dateFrom, setDateFrom] = useState(initialReport.dateFrom);
  const [dateTo, setDateTo] = useState(initialReport.dateTo);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  const submitReport = useCallback((formData: FormData) => {
    startTransition(async () => {
      const result: AppointmentReportActionResult =
        await searchAppointmentReportAction(formData);
      setError(result.error);
      if (result.report) {
        setReport(result.report);
        setDateFrom(result.report.dateFrom);
        setDateTo(result.report.dateTo);
      }
    });
  }, []);

  return (
    <div className="mx-auto grid w-full max-w-6xl gap-6">
      <div>
        <p className="text-sm font-semibold uppercase tracking-[0.14em] text-primary">
          Admin workspace
        </p>
        <h1 className="mt-2 text-3xl font-bold sm:text-4xl">
          Appointment reports
        </h1>
      </div>

      <Card>
        <CardContent className="pt-6">
          <form
            action={submitReport}
            className="grid gap-4 sm:grid-cols-[1fr_1fr_auto]"
          >
            <div className="grid gap-2">
              <label htmlFor="report-date-from" className="text-sm font-medium">
                From (AD)
              </label>
              <Input
                id="report-date-from"
                name="dateFrom"
                type="date"
                value={dateFrom}
                onChange={(event) => setDateFrom(event.target.value)}
                required
              />
            </div>
            <div className="grid gap-2">
              <label htmlFor="report-date-to" className="text-sm font-medium">
                To (AD)
              </label>
              <Input
                id="report-date-to"
                name="dateTo"
                type="date"
                value={dateTo}
                onChange={(event) => setDateTo(event.target.value)}
                required
              />
            </div>
            <div className="flex items-end">
              <Button type="submit" disabled={pending} className="min-h-10">
                {pending ? "Loading…" : "Apply range"}
              </Button>
            </div>
          </form>
          <p className="mt-3 text-xs text-muted-foreground">
            Counts include appointments whose start time falls on the selected
            inclusive dates in {report.timezone}. Report data is aggregate-only.
          </p>
        </CardContent>
      </Card>

      {error ? (
        <p role="alert" className="rounded-xl border border-destructive/40 p-4 text-sm">
          {error}
        </p>
      ) : null}
      {pending ? (
        <p role="status" className="text-sm text-muted-foreground">
          Loading report…
        </p>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Total appointments</CardTitle>
          <p className="text-sm text-muted-foreground">
            {report.dateFrom} through {report.dateTo} · appointment start time
          </p>
        </CardHeader>
        <CardContent>
          <p className="text-4xl font-bold">{report.totalAppointments}</p>
        </CardContent>
      </Card>

      <section aria-labelledby="status-counts-heading" className="grid gap-4">
        <h2 id="status-counts-heading" className="text-xl font-semibold">
          Appointments by status
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {report.statusCounts.map(({ status, count }) => (
            <Card key={status}>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium">
                  {formatStatus(status)}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold">{count}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      <Card>
        <CardHeader>
          <CardTitle>Appointments by service</CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="divide-y">
            {report.serviceCounts.map(({ service, count }, index) => (
              <li
                key={`${service}-${index}`}
                className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0"
              >
                <span className="text-sm">{service}</span>
                <span className="font-semibold tabular-nums">{count}</span>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
