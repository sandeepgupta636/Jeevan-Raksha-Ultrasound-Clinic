import { Suspense } from "react";
import { connection } from "next/server";
import { formatInTimeZone } from "date-fns-tz";
import { AvailabilityPreview } from "@/components/admin/availability-preview";
import { CLINIC_TIME_ZONE } from "@/lib/timezone";
import { getAdminAvailabilityPreview } from "@/server/booking/availability";

export default function AdminAvailabilityPage() {
  return (
    <Suspense fallback={<AvailabilityLoading />}>
      <AdminAvailabilityContent />
    </Suspense>
  );
}

async function AdminAvailabilityContent() {
  await connection();
  const today = formatInTimeZone(new Date(), CLINIC_TIME_ZONE, "yyyy-MM-dd");
  const initialData = await getAdminAvailabilityPreview(today);
  return <AvailabilityPreview initialData={initialData} />;
}

function AvailabilityLoading() {
  return (
    <div
      aria-label="Loading availability preview"
      aria-busy="true"
      className="mx-auto grid w-full max-w-7xl gap-6"
    >
      <div>
        <p className="text-sm font-semibold uppercase tracking-[0.14em] text-primary">
          Admin workspace
        </p>
        <h1 className="mt-2 text-3xl font-bold sm:text-4xl">Availability</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Loading today’s slot preview…
        </p>
      </div>
      <div className="h-[34rem] animate-pulse rounded-xl bg-muted" />
    </div>
  );
}
