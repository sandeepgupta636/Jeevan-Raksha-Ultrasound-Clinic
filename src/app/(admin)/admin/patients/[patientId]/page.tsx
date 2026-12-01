import { connection } from "next/server";
import { notFound } from "next/navigation";
import { PatientDetails } from "@/components/admin/patient-details";
import { getPatientHistoryPage } from "@/server/patients/repository";
import { patientIdInputSchema } from "@/server/patients/schemas";

export default async function AdminPatientDetailPage({
  params,
}: {
  params: Promise<{ patientId: string }>;
}) {
  await connection();
  const { patientId: rawPatientId } = await params;
  const patientId = patientIdInputSchema.safeParse(rawPatientId);
  if (!patientId.success) notFound();

  const result = await getPatientHistoryPage({
    patientId: patientId.data,
  });
  if (!result) notFound();

  return (
    <PatientDetails
      patient={result.patient}
      initialHistory={result.history}
    />
  );
}
