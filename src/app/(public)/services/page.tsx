import Image from "next/image";
import { ArrowRight, Stethoscope } from "lucide-react";
import Link from "next/link";
import { AppointmentCallout } from "@/components/public/appointment-callout";
import { ContentPending } from "@/components/public/content-pending";
import { PageHero } from "@/components/public/page-hero";
import { SectionHeading } from "@/components/shared/section-heading";
import { Button } from "@/components/ui/button";
import { clinicContent, getVerifiedContent } from "@/lib/config/clinic-content";
import { createPublicMetadata } from "@/lib/config/seo";

export const metadata = createPublicMetadata({
  title: "Services",
  description:
    "Medical service information is withheld until confirmed by the clinic.",
  path: "/services",
});

export default function ServicesPage() {
  const services = getVerifiedContent(clinicContent.services);

  return (
    <>
      <PageHero
        eyebrow="Services"
        title="Clinic services"
        description="Only clinic-approved services and descriptions will be presented on this page."
      />

      <section className="site-container py-14 sm:py-20">
        <SectionHeading
          eyebrow="Verified listings"
          title="Available services"
          description="Only clinic-approved services are listed here."
        />
        {services && services.length > 0 ? (
          <div className="grid gap-5 md:grid-cols-2">
            {services.map((service) => (
              <article
                key={service.name}
                className="overflow-hidden rounded-2xl border border-border bg-card"
              >
                {service.image ? (
                  <div className="relative aspect-[16/9] bg-secondary">
                    <Image
                      src={service.image.path}
                      alt={service.image.alt}
                      fill
                      sizes="(max-width: 768px) 100vw, 50vw"
                      className="object-cover"
                    />
                  </div>
                ) : (
                  <div className="grid aspect-[16/9] place-items-center bg-secondary text-primary">
                    <Stethoscope aria-hidden="true" className="size-12" />
                  </div>
                )}
                <div className="p-6 sm:p-7">
                  <h3 className="text-2xl font-semibold">{service.name}</h3>
                  <p className="mt-3 leading-7 text-muted-foreground">
                    {service.description}
                  </p>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <ContentPending title="Service list">
            No medical service descriptions have been approved for publication.
          </ContentPending>
        )}

        <div className="mt-8 rounded-2xl border border-border bg-card p-6 sm:p-8">
          <h2 className="text-xl font-semibold">Service information</h2>
          <p className="mt-2 max-w-2xl leading-7 text-muted-foreground">
            This page does not provide medical advice. Service names and
            descriptions will be added only after the clinic confirms them.
          </p>
          <Button asChild variant="outline" className="mt-5 min-h-11 rounded-full px-5">
            <Link href="/contact">
              Contact information
              <ArrowRight aria-hidden="true" />
            </Link>
          </Button>
        </div>
      </section>
      <AppointmentCallout />
    </>
  );
}
