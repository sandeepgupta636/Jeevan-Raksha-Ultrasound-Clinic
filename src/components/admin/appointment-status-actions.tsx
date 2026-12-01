"use client";

import { useState, useTransition } from "react";
import { AppointmentStatus, type AppointmentStatus as AppointmentStatusType } from "@/lib/appointments/status";
import { Button } from "@/components/ui/button";
import {
  changeAppointmentStatusAction,
  type AppointmentStatusFormState,
} from "@/app/(admin)/admin/actions";
import type {
  AppointmentListFilters,
  AppointmentPage,
} from "@/server/appointments/repository";

const actionLabels: Record<AppointmentStatusType, string> = {
  [AppointmentStatus.PENDING]: "Pending",
  [AppointmentStatus.CONFIRMED]: "Confirm",
  [AppointmentStatus.CHECKED_IN]: "Check in",
  [AppointmentStatus.COMPLETED]: "Complete",
  [AppointmentStatus.CANCELLED]: "Cancel",
  [AppointmentStatus.NO_SHOW]: "Mark no-show",
  [AppointmentStatus.REJECTED]: "Reject",
};

const destructiveActions = new Set<AppointmentStatusType>([
  AppointmentStatus.CANCELLED,
  AppointmentStatus.NO_SHOW,
  AppointmentStatus.REJECTED,
]);

export function AppointmentStatusActions({
  appointmentId,
  expectedStatus,
  allowedTransitions,
  noShowPending,
  filters,
  onPageUpdated,
}: {
  appointmentId: string;
  expectedStatus: AppointmentStatusType;
  allowedTransitions: readonly AppointmentStatusType[];
  noShowPending: boolean;
  filters: AppointmentListFilters;
  onPageUpdated: (page: AppointmentPage) => void;
}) {
  const [state, setState] = useState<AppointmentStatusFormState>({});
  const [pending, startTransition] = useTransition();

  const submitAction = (formData: FormData) => {
    startTransition(async () => {
      const result = await changeAppointmentStatusAction(formData);
      setState(result);
      if (result.page) onPageUpdated(result.page);
    });
  };

  if (allowedTransitions.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        {noShowPending
          ? "No-show is available 15 minutes after the scheduled start."
          : "No further status actions are available."}
      </p>
    );
  }

  return (
    <form action={submitAction} className="grid gap-3">
      <input type="hidden" name="appointmentId" value={appointmentId} />
      <input type="hidden" name="expectedStatus" value={expectedStatus} />
      <input type="hidden" name="search" value={filters.search ?? ""} />
      <input type="hidden" name="status" value={filters.status ?? ""} />
      <input type="hidden" name="dateFrom" value={filters.dateFrom ?? ""} />
      <input type="hidden" name="dateTo" value={filters.dateTo ?? ""} />
      <div className="flex flex-wrap gap-2">
        {allowedTransitions.map((targetStatus) => (
          <Button
            key={targetStatus}
            type="submit"
            name="targetStatus"
            value={targetStatus}
            variant={destructiveActions.has(targetStatus) ? "destructive" : "outline"}
            disabled={pending}
            aria-label={`${actionLabels[targetStatus]} appointment`}
          >
            {pending ? "Updating..." : actionLabels[targetStatus]}
          </Button>
        ))}
      </div>
      {noShowPending ? (
        <p className="text-sm text-muted-foreground">
          No-show is available 15 minutes after the scheduled start.
        </p>
      ) : null}
      {state.error ? (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      ) : null}
      {state.success ? (
        <p role="status" className="text-sm text-primary">
          {state.success}
        </p>
      ) : null}
    </form>
  );
}
