import { AppointmentStatus, type AppointmentStatus as AppointmentStatusType } from "@/lib/appointments/status";

const noTransitions: readonly AppointmentStatusType[] = [];

export const APPOINTMENT_STATUS_TRANSITIONS: Record<
  AppointmentStatusType,
  readonly AppointmentStatusType[]
> = {
  [AppointmentStatus.PENDING]: [
    AppointmentStatus.CONFIRMED,
    AppointmentStatus.REJECTED,
    AppointmentStatus.CANCELLED,
  ],
  [AppointmentStatus.CONFIRMED]: [
    AppointmentStatus.CHECKED_IN,
    AppointmentStatus.CANCELLED,
    AppointmentStatus.NO_SHOW,
  ],
  [AppointmentStatus.CHECKED_IN]: [AppointmentStatus.COMPLETED],
  [AppointmentStatus.COMPLETED]: noTransitions,
  [AppointmentStatus.CANCELLED]: noTransitions,
  [AppointmentStatus.REJECTED]: noTransitions,
  [AppointmentStatus.NO_SHOW]: noTransitions,
};

const NO_SHOW_GRACE_PERIOD_MS = 15 * 60_000;

export function isAppointmentTransitionAllowed(
  currentStatus: AppointmentStatusType,
  targetStatus: AppointmentStatusType,
): boolean {
  return APPOINTMENT_STATUS_TRANSITIONS[currentStatus].includes(targetStatus);
}

export function getAllowedAppointmentTransitions(
  currentStatus: AppointmentStatusType,
  startAt: Date,
  now: Date = new Date(),
): readonly AppointmentStatusType[] {
  return APPOINTMENT_STATUS_TRANSITIONS[currentStatus].filter(
    (targetStatus) =>
      targetStatus !== AppointmentStatus.NO_SHOW ||
      now.getTime() >= startAt.getTime() + NO_SHOW_GRACE_PERIOD_MS,
  );
}

export function isNoShowEligible(
  currentStatus: AppointmentStatusType,
  startAt: Date,
  now: Date,
): boolean {
  return (
    currentStatus === AppointmentStatus.CONFIRMED &&
    now.getTime() >= startAt.getTime() + NO_SHOW_GRACE_PERIOD_MS
  );
}
