import { PageHero } from "@/components/public/page-hero";
import { ContentPending } from "@/components/public/content-pending";
import { SectionHeading } from "@/components/shared/section-heading";
import { clinicContent, getVerifiedContent } from "@/lib/config/clinic-content";
import { createPublicMetadata } from "@/lib/config/seo";

export const metadata = createPublicMetadata({
  title: "About",
  description:
    "Clinic background, mission, vision, and values are awaiting verification.",
  path: "/about",
});

export default function AboutPage() {
  const description = getVerifiedContent(clinicContent.clinic.description);
  const mission = getVerifiedContent(clinicContent.clinic.mission);
  const vision = getVerifiedContent(clinicContent.clinic.vision);
  const values = getVerifiedContent(clinicContent.clinic.values);

  return (
    <>
      <PageHero
        eyebrow="About the clinic"
        title="A closer introduction"
        description="Clinic background and patient information will be added after review with an authorized representative."
      />

      <section className="site-container py-14 sm:py-18">
        <SectionHeading
          eyebrow="Clinic introduction"
          title="About Jeevan Raksha Ultrasound Clinic"
          description="The clinic's own description will be shown here once it has been confirmed."
        />
        {description ? (
          <p className="max-w-3xl text-lg leading-8 text-muted-foreground">
            {description}
          </p>
        ) : (
          <ContentPending title="Clinic introduction">
            A verified description has not been provided for publication.
          </ContentPending>
        )}
      </section>

      <section className="border-y border-border bg-card">
        <div className="site-container py-14 sm:py-18">
          <SectionHeading
            eyebrow="Purpose and values"
            title="What guides the clinic"
            description="Mission, vision, and values are clinic-specific statements and will only be published after approval."
          />
          <div className="grid gap-4 md:grid-cols-3">
            <ContentPending title="Mission">
              {mission ?? "The clinic's mission statement is awaiting verification."}
            </ContentPending>
            <ContentPending title="Vision">
              {vision ?? "The clinic's vision statement is awaiting verification."}
            </ContentPending>
            {values && values.length > 0 ? (
              <article className="rounded-2xl border border-border bg-background p-6 sm:p-8">
                <h3 className="text-xl font-semibold">Clinic values</h3>
                <ul className="mt-4 list-inside list-disc space-y-2 text-muted-foreground">
                  {values.map((value) => (
                    <li key={value}>{value}</li>
                  ))}
                </ul>
              </article>
            ) : (
              <ContentPending title="Clinic values">
                Values will be added after they are confirmed by the clinic.
              </ContentPending>
            )}
          </div>
        </div>
      </section>

      <section className="site-container py-14 sm:py-18">
        <SectionHeading
          eyebrow="Patient experience"
          title="A patient-focused approach"
          description="Information about the patient experience will be shared only when the clinic has reviewed and approved it."
        />
        <ContentPending title="Patient-focused care">
          No clinic-approved description of the patient approach is available
          yet.
        </ContentPending>
      </section>
    </>
  );
}
