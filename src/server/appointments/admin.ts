import "server-only";
import { AppointmentStatus } from "@/generated/prisma/client";
import { prisma } from "@/server/db/client";
import { appointmentStatusActionInputSchema } from "@/server/appointments/schemas";
import {
  isAppointmentTransitionAllowed,
  isNoShowEligible,
} from "@/server/appointments/transitions";

export class AppointmentNotFoundError extends Error {
  constructor() {
    super("Appointment was not found.");
    this.name = "AppointmentNotFoundError";
  }
}

export class AppointmentTransitionNotAllowedError extends Error {
  constructor() {
    super("The requested appointment status transition is not allowed.");
    this.name = "AppointmentTransitionNotAllowedError";
  }
}

export class AppointmentNoShowTooEarlyError extends Error {
  constructor() {
    super("An appointment can be marked no-show only 15 minutes after its start.");
    this.name = "AppointmentNoShowTooEarlyError";
  }
}

export class AppointmentStatusConflictError extends Error {
  constructor() {
    super("Appointment status changed before the requested action was applied.");
    this.name = "AppointmentStatusConflictError";
  }
}

export async function transitionAppointmentStatus(
  input: unknown,
  adminUserId: string,
  now: Date = new Date(),
) {
  const { appointmentId, expectedStatus, targetStatus } =
    appointmentStatusActionInputSchema.parse(input);

  return prisma.$transaction(async (transaction) => {
    const appointment = await transaction.appointment.findUnique({
      where: { id: appointmentId },
      select: { id: true, status: true, startAt: true },
    });
    if (!appointment) throw new AppointmentNotFoundError();
    if (appointment.status !== expectedStatus) {
      throw new AppointmentStatusConflictError();
    }

    if (!isAppointmentTransitionAllowed(appointment.status, targetStatus)) {
      throw new AppointmentTransitionNotAllowedError();
    }

    if (
      targetStatus === AppointmentStatus.NO_SHOW &&
      !isNoShowEligible(appointment.status, appointment.startAt, now)
    ) {
      throw new AppointmentNoShowTooEarlyError();
    }

    const updated = await transaction.appointment.updateMany({
      where: { id: appointment.id, status: expectedStatus },
      data: { status: targetStatus },
    });
    if (updated.count !== 1) throw new AppointmentStatusConflictError();

    await transaction.auditLog.create({
      data: {
        userId: adminUserId,
        action: "APPOINTMENT_STATUS_CHANGED",
        entityType: "Appointment",
        entityId: appointment.id,
        details: {
          fromStatus: appointment.status,
          toStatus: targetStatus,
        },
      },
    });

    return { appointmentId: appointment.id, status: targetStatus };
  });
}
