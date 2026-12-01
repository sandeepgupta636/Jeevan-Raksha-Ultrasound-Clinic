import { ArrowRight } from "lucide-react";
import { BookAppointmentButton } from "@/components/public/book-appointment-button";

export function AppointmentCallout() {
  return (
    <section className="bg-[#07222b] py-14 text-white sm:py-16">
      <div className="site-container flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="max-w-2xl">
          <p className="text-sm font-semibold uppercase tracking-[0.16em] text-[#9fc3c9]">
            Appointment requests
          </p>
          <h2 className="mt-3 text-3xl font-bold">
            Request an appointment online
          </h2>
          <p className="mt-3 text-[#d3e4e7]">
            Available services and times are checked by the clinic booking
            system. Every request remains pending until reviewed by the clinic.
          </p>
        </div>
        <BookAppointmentButton className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-full bg-[#f2b84b] px-6 text-[#1a1200] hover:bg-[#ffca68]">
            Book an appointment
            <ArrowRight aria-hidden="true" />
        </BookAppointmentButton>
      </div>
    </section>
  );
}
