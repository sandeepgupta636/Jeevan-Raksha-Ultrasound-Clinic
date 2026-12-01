import { Suspense } from "react";
import { CircleAlert, CircleCheck } from "lucide-react";
import Link from "next/link";
import { PageHero } from "@/components/public/page-hero";
import { Button } from "@/components/ui/button";
import { createPublicMetadata } from "@/lib/config/seo";
import { toBikramSambatDate } from "@/lib/calendar/bs-ad";
import { formatClinicDateTime } from "@/lib/timezone";
import { formatInTimeZone } from "date-fns-tz";
import {
  findPublicBooking,
  isPendingBooking,
} from "@/server/booking/service";

export const metadata = createPublicMetadata({
  title: "Booking request status",
  description:
    "Check the status of an appointment request submitted through the clinic website.",
  path: "/booking/success",
});

function UnverifiedReference() {
  return (
    <div
      role="status"
      className="mx-auto max-w-2xl rounded-3xl border border-border bg-card p-7 text-center shadow-sm sm:p-10"
    >
      <div className="mx-auto grid size-14 place-items-center rounded-full bg-secondary text-primary">
        <CircleAlert aria-hidden="true" className="size-7" />
      </div>
      <h2 className="mt-5 text-2xl font-semibold">
        No appointment request was verified
      </h2>
      <p className="mt-3 leading-7 text-muted-foreground">
        This page only displays a request after its reference is found. No
        appointment was created from this page.
      </p>
      <Button asChild className="mt-7 min-h-11 rounded-full px-5">
        <Link href="/book-appointment">Return to booking</Link>
      </Button>
    </div>
  );
}

export default function BookingStatusPage({
  searchParams,
}: {
  searchParams: Promise<{ reference?: string | string[] }>;
}) {
  return (
    <Suspense fallback={<BookingStatusLoading />}>
      <BookingStatusContent searchParams={searchParams} />
    </Suspense>
  );
}

async function BookingStatusContent({
  searchParams,
}: {
  searchParams: Promise<{ reference?: string | string[] }>;
}) {
  const { reference } = await searchParams;
  if (
    typeof reference !== "string" ||
    !/^JR-[A-Z0-9_-]{24}$/.test(reference)
  ) {
    return (
      <>
        <PageHero
          eyebrow="Booking status"
          title="Request status"
          description="A booking reference is required to verify a submitted request."
        />
        <section className="site-container py-14 sm:py-20">
          <UnverifiedReference />
        </section>
      </>
    );
  }

  const appointment = await findPublicBooking(reference);
  if (!appointment) {
    return (
      <>
        <PageHero
          eyebrow="Booking status"
          title="Request status"
          description="We could not find a submitted request for that reference."
        />
        <section className="site-container py-14 sm:py-20">
          <UnverifiedReference />
        </section>
      </>
    );
  }

  const pending = isPendingBooking(appointment.status);
  const clinicDate = formatClinicDateTime(appointment.startAt);
  const dateAD = clinicDate.split(" at ")[0];
  const dateBS = toBikramSambatDate(
    formatInTimeZone(appointment.startAt, "Asia/Kathmandu", "yyyy-MM-dd"),
  );

  return (
    <>
      <PageHero
        eyebrow="Booking request"
        title={pending ? "Your request was received" : "Your request was recorded"}
        description={
          pending
            ? "The request is pending clinic review. It is not a confirmed appointment."
            : "This request has been updated since it was submitted."
        }
      />
      <section className="site-container py-14 sm:py-20">
        <div className="mx-auto max-w-2xl rounded-3xl border border-border bg-card p-7 text-center shadow-sm sm:p-10">
          <div className="mx-auto grid size-14 place-items-center rounded-full bg-secondary text-primary">
            <CircleCheck aria-hidden="true" className="size-7" />
          </div>
          <h2 className="mt-5 text-2xl font-semibold">
            {pending ? "Pending clinic review" : "Request status updated"}
          </h2>
          <p className="mt-3 leading-7 text-muted-foreground">
            {pending
              ? "The clinic must manually review and confirm the request. Please keep this reference for your records."
              : "The appointment status is no longer pending. Please contact the clinic for the latest information."}
          </p>
          <dl className="mt-7 grid gap-4 rounded-2xl bg-secondary/60 p-5 text-left sm:grid-cols-2">
            <div>
              <dt className="text-sm text-muted-foreground">Reference</dt>
              <dd className="mt-1 break-all font-mono font-semibold">
                {appointment.referenceNumber}
              </dd>
            </div>
            <div>
              <dt className="text-sm text-muted-foreground">Service</dt>
              <dd className="mt-1 font-medium">
                {appointment.service?.name ?? "Clinic service"}
              </dd>
            </div>
            <div>
              <dt className="text-sm text-muted-foreground">Date (AD)</dt>
              <dd className="mt-1 font-medium">{dateAD}</dd>
            </div>
            <div>
              <dt className="text-sm text-muted-foreground">Date (BS)</dt>
              <dd className="mt-1 font-medium">{dateBS}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-sm text-muted-foreground">
                Clinic time (Asia/Kathmandu)
              </dt>
              <dd className="mt-1 font-medium">
                {clinicDate.split(" at ")[1]}
              </dd>
            </div>
          </dl>
          <Button
            asChild
            variant="outline"
            className="mt-7 min-h-11 rounded-full px-5"
          >
            <Link href="/">Return home</Link>
          </Button>
        </div>
      </section>
    </>
  );
}

function BookingStatusLoading() {
  return (
    <>
      <PageHero
        eyebrow="Booking status"
        title="Checking request status"
        description="Verifying the submitted booking reference."
      />
      <section className="site-container py-14 sm:py-20">
        <div
          role="status"
          aria-busy="true"
          className="mx-auto max-w-2xl rounded-3xl border border-border bg-card p-7 text-center shadow-sm sm:p-10"
        >
          <p className="text-muted-foreground">
            Request details will appear only after the reference is verified.
          </p>
        </div>
      </section>
    </>
  );
}
