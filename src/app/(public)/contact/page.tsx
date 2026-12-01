import { ArrowUpRight, Mail, MapPin, Phone, Clock3 } from "lucide-react";
import { ContentPending } from "@/components/public/content-pending";
import { PageHero } from "@/components/public/page-hero";
import { SectionHeading } from "@/components/shared/section-heading";
import {
  clinicContent,
  getVerifiedContent,
  getVerifiedHttpsUrl,
} from "@/lib/config/clinic-content";
import { createPublicMetadata } from "@/lib/config/seo";

export const metadata = createPublicMetadata({
  title: "Contact",
  description:
    "Clinic address, phone, email, hours, and map details are pending verification.",
  path: "/contact",
});

function ContactDetail({
  label,
  value,
  icon: Icon,
  href,
}: {
  label: string;
  value: string | null;
  icon: typeof Phone;
  href?: string;
}) {
  return (
    <div className="flex gap-4 rounded-2xl border border-border bg-card p-5">
      <div className="grid size-11 shrink-0 place-items-center rounded-xl bg-secondary text-primary">
        <Icon aria-hidden="true" className="size-5" />
      </div>
      <div className="min-w-0">
        <h2 className="font-semibold">{label}</h2>
        {value ? (
          href ? (
            <a
              href={href}
              className="mt-1 inline-block break-words text-muted-foreground underline-offset-4 hover:text-primary hover:underline"
            >
              {value}
            </a>
          ) : (
            <p className="mt-1 whitespace-pre-line break-words text-muted-foreground">
              {value}
            </p>
          )
        ) : (
          <p className="mt-1 text-sm text-muted-foreground">
            Not published pending verification.
          </p>
        )}
      </div>
    </div>
  );
}

export default function ContactPage() {
  const address = getVerifiedContent(clinicContent.contact.address);
  const phone = getVerifiedContent(clinicContent.contact.phone);
  const email = getVerifiedContent(clinicContent.contact.email);
  const openingHours = getVerifiedContent(clinicContent.contact.openingHours);
  const mapUrl = getVerifiedHttpsUrl(clinicContent.contact.mapUrl);
  const phoneHref = phone ? `tel:${phone.replace(/[^\d+]/g, "")}` : undefined;
  const emailHref = email ? `mailto:${email}` : undefined;

  return (
    <>
      <PageHero
        eyebrow="Contact"
        title="Get in touch"
        description="Contact and location information will be added after it has been verified by the clinic."
      />

      <section className="site-container py-14 sm:py-20">
        <div className="grid items-start gap-8 lg:grid-cols-[1.1fr_0.9fr]">
          <div className="space-y-4">
            <ContactDetail
              label="Address"
              value={address}
              icon={MapPin}
            />
            <ContactDetail label="Phone" value={phone} icon={Phone} href={phoneHref} />
            <ContactDetail label="Email" value={email} icon={Mail} href={emailHref} />
            <div className="flex gap-4 rounded-2xl border border-border bg-card p-5">
              <div className="grid size-11 shrink-0 place-items-center rounded-xl bg-secondary text-primary">
                <Clock3 aria-hidden="true" className="size-5" />
              </div>
              <div>
                <h2 className="font-semibold">Opening hours</h2>
                {openingHours && openingHours.length > 0 ? (
                  <ul className="mt-2 space-y-1 text-muted-foreground">
                    {openingHours.map((item) => (
                      <li key={item.day}>
                        {item.day}: {item.hours}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-1 text-sm text-muted-foreground">
                    Not published pending verification.
                  </p>
                )}
              </div>
            </div>
          </div>

          <div className="rounded-3xl border border-border bg-card p-6 sm:p-8">
            <p className="text-sm font-semibold uppercase tracking-[0.14em] text-primary">
              Location
            </p>
            <h2 className="mt-3 text-2xl font-semibold">Map and directions</h2>
            <p className="mt-3 leading-7 text-muted-foreground">
              A map will be provided after the clinic address and destination
              have been verified.
            </p>
            {mapUrl ? (
              <a
                href={mapUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-6 inline-flex min-h-11 items-center gap-2 font-semibold text-primary underline-offset-4 hover:underline"
              >
                Open map
                <ArrowUpRight aria-hidden="true" className="size-4" />
              </a>
            ) : (
              <ContentPending title="Directions">
                No verified map destination is available yet.
              </ContentPending>
            )}
          </div>
        </div>
      </section>

      <section className="border-t border-border bg-card py-12">
        <div className="site-container">
          <SectionHeading
            eyebrow="Get in touch"
            title="Contact interaction"
            description="This site does not collect patient information."
          />
          <ContentPending title="Available contact methods">
            Phone and email links will become available when verified contact
            details are supplied.
          </ContentPending>
        </div>
      </section>
    </>
  );
}
