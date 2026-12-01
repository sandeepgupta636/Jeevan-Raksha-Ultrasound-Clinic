export type ContentField<T> = Readonly<{
  value: T | null;
  verified: boolean;
}>;

export type ApprovedImage = Readonly<{
  path: `/images/${string}`;
  alt: string;
}>;

export type ClinicService = Readonly<{
  name: string;
  description: string;
  image?: ApprovedImage;
}>;

export type OpeningHour = Readonly<{
  day: string;
  hours: string;
}>;

const unverified = <T>(value: T | null): ContentField<T> => ({
  value,
  verified: false,
});

export const clinicContent = {
  identity: {
    name: "Jeevan Raksha Ultrasound Clinic",
    nepaliName: "जिवन रक्षा अल्ट्रासाउन्ड क्लिनिक",
  },
  clinic: {
    description: unverified<string>(null),
    mission: unverified<string>(null),
    vision: unverified<string>(null),
    values: unverified<string[]>([]),
  },
  doctor: {
    name: unverified<string>(null),
    qualifications: unverified<string[]>([]),
    experience: unverified<string>(null),
    specialization: unverified<string>(null),
    introduction: unverified<string>(null),
    photograph: unverified<ApprovedImage>(null),
  },
  services: unverified<ClinicService[]>([]),
  contact: {
    address: unverified<string>(null),
    phone: unverified<string>(null),
    email: unverified<string>(null),
    openingHours: unverified<OpeningHour[]>([]),
    mapUrl: unverified<string>(null),
  },
  productionDomain: unverified<string>(null),
} as const;

export function getVerifiedContent<T>(field: ContentField<T>): T | null {
  return field.verified ? field.value : null;
}

export function getVerifiedHttpsUrl(
  field: ContentField<string>,
): string | null {
  const value = getVerifiedContent(field);
  if (!value) {
    return null;
  }

  const url = new URL(value);
  if (url.protocol !== "https:") {
    throw new Error("Verified public URLs must use HTTPS.");
  }

  return url.toString();
}
