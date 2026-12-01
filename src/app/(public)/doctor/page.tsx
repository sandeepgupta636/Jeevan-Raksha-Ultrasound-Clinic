import Image from "next/image";
import { ArrowRight, UserRound } from "lucide-react";
import Link from "next/link";
import { AppointmentCallout } from "@/components/public/appointment-callout";
import { ContentPending } from "@/components/public/content-pending";
import { PageHero } from "@/components/public/page-hero";
import { SectionHeading } from "@/components/shared/section-heading";
import { Button } from "@/components/ui/button";
import { clinicContent, getVerifiedContent } from "@/lib/config/clinic-content";
import { createPublicMetadata } from "@/lib/config/seo";

export const metadata = createPublicMetadata({
  title: "Doctor",
  description:
    "The doctor profile, qualifications, experience, and approved photograph are awaiting verification.",
  path: "/doctor",
});

export default function DoctorPage() {
  const name = getVerifiedContent(clinicContent.doctor.name);
  const qualifications = getVerifiedContent(
    clinicContent.doctor.qualifications,
  );
  const experience = getVerifiedContent(clinicContent.doctor.experience);
  const specialization = getVerifiedContent(
    clinicContent.doctor.specialization,
  );
  const introduction = getVerifiedContent(clinicContent.doctor.introduction);
  const photograph = getVerifiedContent(clinicContent.doctor.photograph);

  return (
    <>
      <PageHero
        eyebrow="Doctor profile"
        title={name ?? "Meet the doctor"}
        description="Professional profile details are withheld until they have been verified by the clinic."
      />

      <section className="site-container py-14 sm:py-20">
        <div className="grid items-start gap-8 lg:grid-cols-[0.8fr_1.2fr]">
          <div className="relative mx-auto aspect-[4/5] w-full max-w-sm overflow-hidden rounded-3xl border border-border bg-secondary">
            {photograph ? (
              <Image
                src={photograph.path}
                alt={photograph.alt}
                fill
                sizes="(max-width: 1024px) 100vw, 35vw"
                className="object-cover"
              />
            ) : (
              <div className="flex h-full flex-col items-center justify-center gap-4 p-8 text-center">
                <div className="grid size-20 place-items-center rounded-full bg-card text-primary">
                  <UserRound aria-hidden="true" className="size-10" />
                </div>
                <p className="max-w-xs text-sm text-muted-foreground">
                  No approved doctor photograph has been provided.
                </p>
              </div>
            )}
          </div>

          <div>
            <SectionHeading
              eyebrow="Professional profile"
              title={name ?? "Profile details pending"}
              description="No qualifications, experience, or professional claims are displayed until verified."
            />
            {introduction ? (
              <p className="max-w-2xl text-lg leading-8 text-muted-foreground">
                {introduction}
              </p>
            ) : (
              <ContentPending title="Professional introduction">
                An approved professional introduction has not been provided.
              </ContentPending>
            )}

            <dl className="mt-8 grid gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-border bg-card p-5">
                <dt className="text-sm font-medium text-muted-foreground">
                  Qualifications
                </dt>
                <dd className="mt-2 font-semibold">
                  {qualifications && qualifications.length > 0
                    ? qualifications.join(", ")
                    : "Awaiting verification"}
                </dd>
              </div>
              <div className="rounded-xl border border-border bg-card p-5">
                <dt className="text-sm font-medium text-muted-foreground">
                  Specialization
                </dt>
                <dd className="mt-2 font-semibold">
                  {specialization ?? "Awaiting verification"}
                </dd>
              </div>
              <div className="rounded-xl border border-border bg-card p-5 sm:col-span-2">
                <dt className="text-sm font-medium text-muted-foreground">
                  Professional experience
                </dt>
                <dd className="mt-2 font-semibold">
                  {experience ?? "Awaiting verification"}
                </dd>
              </div>
            </dl>

            <Button asChild variant="outline" className="mt-7 min-h-11 rounded-full px-5">
              <Link href="/about">
                About the clinic
                <ArrowRight aria-hidden="true" />
              </Link>
            </Button>
          </div>
        </div>
      </section>
      <AppointmentCallout />
    </>
  );
}
