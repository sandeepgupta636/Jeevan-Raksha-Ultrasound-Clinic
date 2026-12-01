import { Activity, ArrowRight, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { AppointmentCallout } from "@/components/public/appointment-callout";
import { ContentPending } from "@/components/public/content-pending";
import { SectionHeading } from "@/components/shared/section-heading";
import { Button } from "@/components/ui/button";
import { BookAppointmentButton } from "@/components/public/book-appointment-button";
import {
  clinicContent,
  getVerifiedContent,
} from "@/lib/config/clinic-content";
import { createPublicMetadata } from "@/lib/config/seo";

export const metadata = createPublicMetadata({
  title: "Home",
  description:
    "Clinic profile information is being verified before it is published.",
  path: "/",
});

export default function HomePage() {
  const clinicDescription = getVerifiedContent(clinicContent.clinic.description);
  const doctorName = getVerifiedContent(clinicContent.doctor.name);
  const doctorIntroduction = getVerifiedContent(
    clinicContent.doctor.introduction,
  );
  const services = getVerifiedContent(clinicContent.services);

  return (
    <>
      <section className="overflow-hidden bg-[#07222b] text-white">
        <div className="site-container grid min-h-[34rem] items-center gap-12 py-16 sm:py-20 lg:grid-cols-[1.15fr_0.85fr]">
          <div className="max-w-3xl">
            <p className="mb-5 text-sm font-semibold uppercase tracking-[0.16em] text-[#9fc3c9]">
              {clinicContent.identity.name}
            </p>
            <h1 className="max-w-3xl text-4xl font-bold leading-tight sm:text-5xl lg:text-6xl">
              Clinic information, prepared with care.
            </h1>
            <p className="mt-6 max-w-2xl text-lg leading-8 text-[#d3e4e7]">
              Public profile details are being reviewed and will be added after
              verification by an authorized clinic representative.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button
                asChild
                size="lg"
                className="min-h-12 rounded-full bg-[#f2b84b] px-6 text-[#1a1200] hover:bg-[#ffca68]"
              >
                <Link href="/about">
                  About the clinic
                  <ArrowRight aria-hidden="true" />
                </Link>
              </Button>
              <BookAppointmentButton className="min-h-12 rounded-full border border-white/30 bg-transparent px-6 text-white hover:bg-white/10">Book Appointment</BookAppointmentButton>
            </div>
          </div>

          <aside className="rounded-3xl border border-white/15 bg-white/[0.06] p-7 sm:p-8">
            <div className="flex items-center justify-between gap-4">
              <div className="grid size-14 place-items-center rounded-2xl bg-[#58d6c2]/15 text-[#58d6c2]">
                <Activity aria-hidden="true" className="size-7" />
              </div>
              <span className="rounded-full border border-[#f2b84b]/40 px-3 py-1 text-xs font-medium text-[#f2d89e]">
                Content in review
              </span>
            </div>
            <h2 className="mt-7 text-2xl font-semibold">Verified information</h2>
            <p className="mt-3 leading-7 text-[#c3dce0]">
              Clinic, doctor, service, and contact details will only appear here
              once they are confirmed for publication.
            </p>
            <div className="mt-7 flex items-start gap-3 border-t border-white/15 pt-5 text-sm text-[#c3dce0]">
              <ShieldCheck
                aria-hidden="true"
                className="mt-0.5 size-5 shrink-0 text-[#58d6c2]"
              />
              <p>Unverified profile claims are intentionally withheld.</p>
            </div>
          </aside>
        </div>
      </section>

      <section className="site-container py-16 sm:py-20">
        <SectionHeading
          eyebrow="Clinic profile"
          title="About the clinic"
          description="The clinic introduction will be published here once its wording has been reviewed."
        />
        {clinicDescription ? (
          <p className="max-w-3xl text-lg leading-8 text-muted-foreground">
            {clinicDescription}
          </p>
        ) : (
          <ContentPending title="Clinic introduction">
            A verified clinic description has not been provided yet.
          </ContentPending>
        )}
        <Link
          href="/about"
          className="mt-6 inline-flex min-h-11 items-center gap-2 font-semibold text-primary underline-offset-4 hover:underline"
        >
          More about the clinic <ArrowRight aria-hidden="true" className="size-4" />
        </Link>
      </section>

      <section className="border-y border-border bg-card">
        <div className="site-container py-16 sm:py-20">
          <SectionHeading
            eyebrow="Doctor"
            title={doctorName ? `Meet ${doctorName}` : "Doctor introduction"}
            description="Doctor profile information is shown only after the clinic has verified it."
          />
          {doctorName && doctorIntroduction ? (
            <div className="max-w-3xl rounded-2xl border border-border bg-background p-6 sm:p-8">
              <h3 className="text-xl font-semibold">{doctorName}</h3>
              <p className="mt-3 leading-7 text-muted-foreground">
                {doctorIntroduction}
              </p>
            </div>
          ) : (
            <ContentPending title="Doctor profile">
              The doctor&apos;s name, qualifications, profile, and approved
              photograph are not available for publication yet.
            </ContentPending>
          )}
          <Link
            href="/doctor"
            className="mt-6 inline-flex min-h-11 items-center gap-2 font-semibold text-primary underline-offset-4 hover:underline"
          >
            View doctor profile{" "}
            <ArrowRight aria-hidden="true" className="size-4" />
          </Link>
        </div>
      </section>

      <section className="site-container py-16 sm:py-20">
        <SectionHeading
          eyebrow="Services"
          title="Service information"
          description="Only clinic-confirmed services and descriptions will be listed."
        />
        {services && services.length > 0 ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {services.map((service) => (
              <article
                key={service.name}
                className="rounded-2xl border border-border bg-card p-6"
              >
                <h3 className="text-xl font-semibold">{service.name}</h3>
                <p className="mt-3 leading-7 text-muted-foreground">
                  {service.description}
                </p>
              </article>
            ))}
          </div>
        ) : (
          <ContentPending title="Clinic services">
            No service list has been approved for publication yet.
          </ContentPending>
        )}
        <Link
          href="/services"
          className="mt-6 inline-flex min-h-11 items-center gap-2 font-semibold text-primary underline-offset-4 hover:underline"
        >
          Services page <ArrowRight aria-hidden="true" className="size-4" />
        </Link>
      </section>

      <section className="border-y border-border bg-card">
        <div className="site-container py-16 sm:py-20">
          <SectionHeading
            eyebrow="Your visit"
            title="Why choose the clinic"
            description="The clinic's care approach, facilities, and other distinguishing details will be shared after verification."
          />
          <ContentPending title="Clinic approach and facilities">
            No verified details about the clinic&apos;s approach or facilities have
            been provided for publication.
          </ContentPending>
        </div>
      </section>

      <AppointmentCallout />

      <section className="site-container py-16 sm:py-20">
        <SectionHeading
          eyebrow="Contact"
          title="Location and contact"
          description="Address, contact methods, opening hours, and directions will appear here once verified."
        />
        <ContentPending title="Clinic contact details">
          No verified address, phone number, email, opening hours, or map
          destination is available yet.
        </ContentPending>
        <Link
          href="/contact"
          className="mt-6 inline-flex min-h-11 items-center gap-2 font-semibold text-primary underline-offset-4 hover:underline"
        >
          Contact page <ArrowRight aria-hidden="true" className="size-4" />
        </Link>
      </section>
    </>
  );
}
