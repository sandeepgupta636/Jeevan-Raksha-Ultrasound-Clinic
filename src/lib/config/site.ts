import { clinicContent } from "@/lib/config/clinic-content";

export const siteConfig = {
  name: clinicContent.identity.name,
  devanagariName: clinicContent.identity.nepaliName,
  clinicTimeZone: "Asia/Kathmandu",
} as const;
