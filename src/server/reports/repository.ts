import "server-only";
import { APPOINTMENT_STATUSES } from "@/lib/appointments/status";
import { addCalendarDays, getClinicCalendarInstantRange } from "@/lib/calendar/date-range";
import { CLINIC_TIME_ZONE } from "@/lib/timezone";
import { prisma } from "@/server/db/client";
import {
  appointmentReportInputSchema,
  type AppointmentReportInput,
} from "@/server/reports/schemas";

export async function getAppointmentReport(input: unknown) {
  const parsed = appointmentReportInputSchema.parse(input);
  const { rangeStartAt, rangeEndAt } = getClinicCalendarInstantRange({
    rangeStart: parsed.dateFrom,
    rangeEnd: addCalendarDays(parsed.dateTo, 1),
  });
  const where = {
    startAt: { gte: rangeStartAt, lt: rangeEndAt },
  };

  const [totalAppointments, statusGroups, serviceGroups, services] =
    await Promise.all([
      prisma.appointment.count({ where }),
      prisma.appointment.groupBy({
        by: ["status"],
        where,
        _count: { _all: true },
      }),
      prisma.appointment.groupBy({
        by: ["serviceId"],
        where,
        _count: { _all: true },
      }),
      prisma.service.findMany({
        orderBy: [{ displayOrder: "asc" }, { name: "asc" }, { id: "asc" }],
        select: { id: true, name: true },
      }),
    ]);

  const countsByStatus = new Map<string, number>(
    statusGroups.map(({ status, _count }) => [status, _count._all]),
  );
  const countsByService = new Map(
    serviceGroups.map(({ serviceId, _count }) => [serviceId, _count._all]),
  );

  return {
    dateFrom: parsed.dateFrom,
    dateTo: parsed.dateTo,
    timezone: CLINIC_TIME_ZONE,
    totalAppointments,
    statusCounts: APPOINTMENT_STATUSES.map((status) => ({
      status,
      count: countsByStatus.get(status) ?? 0,
    })),
    serviceCounts: [
      ...services.map(({ id, name }) => ({
        service: name,
        count: countsByService.get(id) ?? 0,
      })),
      {
        service: "No service recorded",
        count: countsByService.get(null) ?? 0,
      },
    ],
  };
}

export type AppointmentReport = Awaited<
  ReturnType<typeof getAppointmentReport>
>;
export type AppointmentReportFilters = AppointmentReportInput;
