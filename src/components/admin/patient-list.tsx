"use client";

import { useCallback, useState, useTransition } from "react";
import { formatInTimeZone } from "date-fns-tz";
import Link from "next/link";
import { searchAdminPatientsAction } from "@/app/(admin)/admin/patients/actions";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { CLINIC_TIME_ZONE } from "@/lib/timezone";
import type {
  PatientPage,
} from "@/server/patients/repository";
import type {
  PatientListActionResult,
} from "@/app/(admin)/admin/patients/actions";
import type { PatientListFilters } from "@/server/patients/schemas";

export function PatientList({
  initialPage,
}: {
  initialPage: PatientPage;
}) {
  const [page, setPage] = useState(initialPage);
  const [filters, setFilters] = useState<PatientListFilters>({ limit: 25 });
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  const submitPage = useCallback(
    (formData: FormData) => {
      startTransition(async () => {
        const result: PatientListActionResult =
          await searchAdminPatientsAction(formData);
        setError(result.error);
        if (result.page && result.filters) {
          setPage(result.page);
          setFilters(result.filters);
        }
      });
    },
    [],
  );

  const clearSearch = () => {
    const formData = new FormData();
    formData.set("limit", String(filters.limit));
    submitPage(formData);
  };

  return (
    <div className="mx-auto grid w-full max-w-5xl gap-6">
      <div>
        <p className="text-sm font-semibold uppercase tracking-[0.14em] text-primary">
          Admin workspace
        </p>
        <h1 className="mt-2 text-3xl font-bold sm:text-4xl">Patients</h1>
      </div>

      <Card>
        <CardContent className="pt-6">
          <form action={submitPage} className="flex flex-col gap-3 sm:flex-row">
            <label className="sr-only" htmlFor="patient-search">
              Search by patient name, phone, or email
            </label>
            <Input
              id="patient-search"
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
              placeholder="Name, phone, or email"
            />
            <input type="hidden" name="limit" value={filters.limit} />
            <Button type="submit" disabled={pending}>
              {pending ? "Searching…" : "Search"}
            </Button>
            {filters.search ? (
              <Button
                type="button"
                variant="outline"
                disabled={pending}
                onClick={clearSearch}
              >
                Clear
              </Button>
            ) : null}
          </form>
        </CardContent>
      </Card>

      {error ? (
        <p role="alert" className="rounded-xl border border-destructive/40 p-4 text-sm">
          {error}
        </p>
      ) : null}
      {pending ? (
        <p role="status" className="text-sm text-muted-foreground">
          Loading patient records…
        </p>
      ) : null}

      {page.items.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center">
            <h2 className="font-semibold">
              {filters.search ? "No patients found" : "No patient records"}
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              {filters.search
                ? "Try another name, phone number, or email."
                : "Patient records will appear here when available."}
            </p>
          </CardContent>
        </Card>
      ) : (
        <section aria-label="Patient records" className="grid gap-3">
          {page.items.map((patient) => (
            <Card key={patient.id}>
              <CardHeader>
                <CardTitle className="text-base">
                  <Link
                    href={`/admin/patients/${encodeURIComponent(patient.id)}`}
                    className="text-primary underline-offset-4 hover:underline"
                  >
                    {patient.fullName}
                  </Link>
                </CardTitle>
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
                    <dt className="font-medium">Email</dt>
                    <dd className="mt-1 break-all text-muted-foreground">
                      {patient.email ?? "Not provided"}
                    </dd>
                  </div>
                  <div>
                    <dt className="font-medium">Created (AD)</dt>
                    <dd className="mt-1 text-muted-foreground">
                      {formatInTimeZone(
                        patient.createdAt,
                        CLINIC_TIME_ZONE,
                        "d MMM yyyy",
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt className="font-medium">Appointments</dt>
                    <dd className="mt-1 text-muted-foreground">
                      {patient._count.appointments}
                    </dd>
                  </div>
                </dl>
              </CardContent>
            </Card>
          ))}
        </section>
      )}

      <nav aria-label="Patient pages" className="flex justify-between gap-3">
        {page.previousCursor ? (
          <form action={submitPage}>
            <PageFields
              search={filters.search}
              limit={filters.limit}
              cursor={page.previousCursor}
              direction="previous"
            />
            <Button type="submit" variant="outline" disabled={pending}>
              Previous
            </Button>
          </form>
        ) : (
          <span />
        )}
        {page.nextCursor ? (
          <form action={submitPage}>
            <PageFields
              search={filters.search}
              limit={filters.limit}
              cursor={page.nextCursor}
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
  search,
  limit,
  cursor,
  direction,
}: {
  search?: string;
  limit: number;
  cursor: string;
  direction: "next" | "previous";
}) {
  return (
    <>
      <input type="hidden" name="search" value={search ?? ""} />
      <input type="hidden" name="limit" value={limit} />
      <input type="hidden" name="cursor" value={cursor} />
      <input type="hidden" name="direction" value={direction} />
    </>
  );
}
