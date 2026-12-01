import { Suspense } from "react";
import { connection } from "next/server";
import { PatientList } from "@/components/admin/patient-list";
import { listPatientPage } from "@/server/patients/repository";

export default function AdminPatientsPage() {
  return (
    <Suspense fallback={<PatientListLoading />}>
      <PatientListContent />
    </Suspense>
  );
}

async function PatientListContent() {
  await connection();
  const page = await listPatientPage();

  return <PatientList initialPage={page} />;
}

function PatientListLoading() {
  return (
    <div aria-label="Loading patient list" aria-busy="true" className="mx-auto grid w-full max-w-7xl gap-6">
      <div>
        <p className="text-sm font-semibold uppercase tracking-[0.14em] text-primary">
          Admin workspace
        </p>
        <h1 className="mt-2 text-3xl font-bold sm:text-4xl">Patients</h1>
        <p className="mt-2 text-sm text-muted-foreground">Loading patient records…</p>
      </div>
      <div className="h-14 animate-pulse rounded-xl bg-muted" />
      <div className="space-y-3">
        {Array.from({ length: 5 }, (_, index) => (
          <div key={index} className="h-20 animate-pulse rounded-xl bg-muted" />
        ))}
      </div>
    </div>
  );
}
