import type { Metadata } from "next";
import {
  clinicContent,
  getVerifiedHttpsUrl,
} from "@/lib/config/clinic-content";
import { siteConfig } from "@/lib/config/site";

const configuredOrigin = getVerifiedHttpsUrl(clinicContent.productionDomain);
const canonicalOrigin = configuredOrigin ? new URL(configuredOrigin) : null;

if (
  canonicalOrigin &&
  (canonicalOrigin.pathname !== "/" ||
    canonicalOrigin.search.length > 0 ||
    canonicalOrigin.hash.length > 0)
) {
  throw new Error("The confirmed production domain must be an origin only.");
}

export const seoConfig = {
  indexingEnabled: false,
  canonicalOrigin: canonicalOrigin ? new URL(canonicalOrigin) : null,
} as const;

const robots: Metadata["robots"] = {
  index: seoConfig.indexingEnabled,
  follow: seoConfig.indexingEnabled,
  googleBot: {
    index: seoConfig.indexingEnabled,
    follow: seoConfig.indexingEnabled,
    noimageindex: !seoConfig.indexingEnabled,
  },
};

const defaultDescription =
  "Public clinic information is being verified and is not yet available.";

export const rootMetadata: Metadata = {
  metadataBase: seoConfig.canonicalOrigin ?? undefined,
  title: {
    default: siteConfig.name,
    template: `%s | ${siteConfig.name}`,
  },
  description: defaultDescription,
  robots,
  openGraph: {
    title: siteConfig.name,
    description: defaultDescription,
    siteName: siteConfig.name,
    type: "website",
  },
};

export function createPublicMetadata({
  title,
  description,
  path,
}: {
  title: string;
  description: string;
  path: string;
}): Metadata {
  const canonical = seoConfig.canonicalOrigin
    ? new URL(path, seoConfig.canonicalOrigin).toString()
    : undefined;

  return {
    title,
    description,
    robots,
    alternates: canonical ? { canonical } : undefined,
    openGraph: {
      title: `${title} | ${siteConfig.name}`,
      description,
      siteName: siteConfig.name,
      type: "website",
      ...(canonical ? { url: canonical } : {}),
    },
  };
}
