import { PageHero } from "@/components/public/page-hero";
import { BookAppointmentButton } from "@/components/public/book-appointment-button";
import { createPublicMetadata } from "@/lib/config/seo";

export const metadata = createPublicMetadata({
  title: "Book an appointment",
  description:
    "Choose a clinic service and request an available appointment time.",
  path: "/book-appointment",
});

export default function BookingPage() {
  return (
    <>
      <PageHero
        eyebrow="Appointments"
        title="Request an appointment"
        description="Choose a date and available time. Every request remains pending until the doctor reviews it."
      />

      <section className="site-container py-10 sm:py-16">
        <div className="mx-auto max-w-4xl">
          <div className="mb-6 rounded-2xl border border-[#d6a53e]/50 bg-[#fff7e6] p-5 text-sm leading-6 text-[#3c2d0b] dark:bg-[#382b12] dark:text-[#fff1c8]">
            <strong>Important:</strong> Submitting a request does not confirm
            an appointment. The doctor or clinic administrator must review and
            confirm it manually.
          </div>
          <div className="rounded-3xl border border-border bg-card p-8 text-center">
            <p className="mb-5 text-muted-foreground">Appointments can be requested for tomorrow or the following day.</p>
            <BookAppointmentButton className="min-h-12 rounded-full bg-primary px-6 font-semibold text-primary-foreground">Book Appointment</BookAppointmentButton>
          </div>
        </div>
      </section>
    </>
  );
}
