import { Badge } from "@/components/ui/badge";
import type { AppointmentStatus } from "@/lib/appointments/status";

const statusStyles: Record<AppointmentStatus, string> = {
  PENDING: "border-amber-300 bg-amber-50 text-amber-900",
  CONFIRMED: "border-sky-300 bg-sky-50 text-sky-900",
  CHECKED_IN: "border-teal-300 bg-teal-50 text-teal-900",
  COMPLETED: "border-emerald-300 bg-emerald-50 text-emerald-900",
  CANCELLED: "border-slate-300 bg-slate-100 text-slate-700",
  REJECTED: "border-rose-300 bg-rose-50 text-rose-900",
  NO_SHOW: "border-orange-300 bg-orange-50 text-orange-900",
};

export function AppointmentStatusBadge({
  status,
}: {
  status: AppointmentStatus;
}) {
  return (
    <Badge variant="outline" className={statusStyles[status]}>
      {status.replaceAll("_", " ")}
    </Badge>
  );
}
