"use client";

import { useActionState, useState } from "react";
import { formatInTimeZone } from "date-fns-tz";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  createBlockedPeriodAction,
  deleteBlockedPeriodAction,
  saveClinicSettingsAction,
  saveServiceAction,
  saveWorkingHoursWeekAction,
  type SettingsActionState,
} from "@/app/(admin)/admin/settings/actions";
import { CLINIC_TIME_ZONE } from "@/lib/timezone";

const daysOfWeek = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

type SettingsData = {
  settings: {
    defaultAppointmentDurationMinutes: number;
    minimumAdvanceMinutes: number | null;
    maximumAdvanceDays: number | null;
    calendarDisplayPreference: "AD" | "BS";
    bookingEnabled: boolean;
  } | null;
  services: Array<{
    id: string;
    name: string;
    description: string;
    durationMinutes: number | null;
    isActive: boolean;
    displayOrder: number;
  }>;
  workingHours: Array<{
    dayOfWeek: number;
    isOpen: boolean;
    openingTime: string;
    closingTime: string;
  }>;
  blockedPeriods: Array<{
    id: string;
    startDateTime: Date;
    endDateTime: Date;
    reason: string | null;
  }>;
};

const initialState: SettingsActionState = {};

export function ClinicSettings({ data }: { data: SettingsData }) {
  return (
    <div className="mx-auto grid w-full max-w-5xl gap-6">
      <header>
        <p className="text-sm font-semibold uppercase tracking-[0.14em] text-primary">
          Admin workspace
        </p>
        <h1 className="mt-2 text-3xl font-bold sm:text-4xl">Clinic settings</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          Manage booking configuration and internal availability. Times use{" "}
          {CLINIC_TIME_ZONE}; only verified service information should be made
          public.
        </p>
      </header>

      <ClinicBookingSettingsForm settings={data.settings} />
      <ServiceManagement services={data.services} />
      <WeeklyWorkingHoursForm workingHours={data.workingHours} />
      <BlockedPeriodsSection blockedPeriods={data.blockedPeriods} />
    </div>
  );
}

function Feedback({ state }: { state: SettingsActionState }) {
  return (
    <>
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
    </>
  );
}

function ClinicBookingSettingsForm({
  settings,
}: {
  settings: SettingsData["settings"];
}) {
  const savedCalendarPreference =
    settings?.calendarDisplayPreference ?? "AD";
  const savedBookingEnabled = settings?.bookingEnabled ?? false;
  const [calendarDisplayPreference, setCalendarDisplayPreference] = useState(
    savedCalendarPreference,
  );
  const [bookingEnabled, setBookingEnabled] = useState(
    savedBookingEnabled,
  );
  const [previousSavedSettings, setPreviousSavedSettings] = useState({
    calendarDisplayPreference: savedCalendarPreference,
    bookingEnabled: savedBookingEnabled,
  });

  if (
    previousSavedSettings.calendarDisplayPreference !==
      savedCalendarPreference ||
    previousSavedSettings.bookingEnabled !== savedBookingEnabled
  ) {
    setPreviousSavedSettings({
      calendarDisplayPreference: savedCalendarPreference,
      bookingEnabled: savedBookingEnabled,
    });
    setCalendarDisplayPreference(savedCalendarPreference);
    setBookingEnabled(savedBookingEnabled);
  }

  const [state, formAction, pending] = useActionState(
    saveClinicSettingsAction,
    initialState,
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle>Booking configuration</CardTitle>
        <CardDescription>
          This clinic-wide duration determines all new booking slots. Legacy
          service duration values are retained for history only. Changing the
          setting affects future bookings; existing appointments retain
          their saved duration.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {!settings ? (
          <p className="mb-4 text-sm text-muted-foreground">
            Clinic settings are not initialized yet. Set a valid clinic duration
            before enabling bookings.
          </p>
        ) : null}
        <form action={formAction} className="grid gap-5">
          <div className="grid gap-2 sm:max-w-sm">
            <label htmlFor="clinic-default-duration" className="text-sm font-medium">
              Clinic-wide appointment interval (minutes)
            </label>
            <Input
              id="clinic-default-duration"
              name="defaultAppointmentDurationMinutes"
              type="number"
              min={1}
              step={1}
              required
              defaultValue={settings?.defaultAppointmentDurationMinutes}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-2">
              <label htmlFor="clinic-minimum-advance" className="text-sm font-medium">
                Minimum advance (minutes, optional)
              </label>
              <Input
                id="clinic-minimum-advance"
                name="minimumAdvanceMinutes"
                type="number"
                min={0}
                step={1}
                defaultValue={settings?.minimumAdvanceMinutes ?? ""}
              />
            </div>
            <div className="grid gap-2">
              <label htmlFor="clinic-maximum-advance" className="text-sm font-medium">
                Maximum booking horizon (days, optional)
              </label>
              <Input
                id="clinic-maximum-advance"
                name="maximumAdvanceDays"
                type="number"
                min={1}
                step={1}
                defaultValue={settings?.maximumAdvanceDays ?? ""}
              />
            </div>
          </div>
          <div className="grid gap-2 sm:max-w-sm">
            <label htmlFor="calendar-display" className="text-sm font-medium">
              Preferred calendar display
            </label>
            <select
              id="calendar-display"
              name="calendarDisplayPreference"
              value={calendarDisplayPreference}
              onChange={(event) => {
                const value = event.currentTarget.value;
                if (value === "AD" || value === "BS") {
                  setCalendarDisplayPreference(value);
                }
              }}
              className="h-10 rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="AD">Gregorian (AD)</option>
              <option value="BS">Bikram Sambat (BS)</option>
            </select>
          </div>
          <div className="grid gap-2 sm:max-w-sm">
            <label htmlFor="booking-enabled" className="text-sm font-medium">
              Public appointment booking
            </label>
            <select
              id="booking-enabled"
              name="bookingEnabled"
              value={bookingEnabled ? "true" : "false"}
              onChange={(event) =>
                setBookingEnabled(event.target.value === "true")
              }
              className="h-10 rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="false">Disabled</option>
              <option value="true">Enabled</option>
            </select>
            <p className="text-xs text-muted-foreground">
              Enabling requires at least one active service and one open weekday.
              Public services and availability will reflect saved settings.
            </p>
          </div>
          <Feedback state={state} />
          <Button type="submit" disabled={pending} className="w-fit">
            {pending ? "Saving..." : "Save booking settings"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

function ServiceManagement({
  services,
}: {
  services: SettingsData["services"];
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Services</CardTitle>
        <CardDescription>
          Manage service records and descriptions for clinic administration.
          Public appointment requests do not select a service; activation and
          legacy service duration values do not change booking availability.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-5">
        {services.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No services have been configured.
          </p>
        ) : (
          <div className="grid gap-4">
            {services.map((service) => (
              <ServiceForm key={service.id} service={service} />
            ))}
          </div>
        )}
        <div className="border-t border-border pt-5">
          <h3 className="mb-3 font-semibold">Add service</h3>
          <ServiceForm />
        </div>
      </CardContent>
    </Card>
  );
}

function ServiceForm({
  service,
}: {
  service?: SettingsData["services"][number];
}) {
  const [state, formAction, pending] = useActionState(
    saveServiceAction,
    initialState,
  );

  return (
    <form action={formAction} className="grid gap-4 rounded-lg border border-border p-4">
      {service ? (
        <input type="hidden" name="serviceId" value={service.id} />
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-2">
          <label htmlFor={`service-name-${service?.id ?? "new"}`} className="text-sm font-medium">
            Service name
          </label>
          <Input
            id={`service-name-${service?.id ?? "new"}`}
            name="name"
            required
            maxLength={160}
            defaultValue={service?.name}
          />
        </div>
        <div className="grid content-center gap-1 text-sm text-muted-foreground">
          <span>Legacy service duration</span>
          <span>{service?.durationMinutes ? `${service.durationMinutes} minutes (not used for bookings)` : "Not set"}</span>
          <input type="hidden" name="durationMinutes" value={service?.durationMinutes ?? ""} />
        </div>
      </div>
      <div className="grid gap-2">
        <label htmlFor={`service-description-${service?.id ?? "new"}`} className="text-sm font-medium">
          Public description
        </label>
        <textarea
          id={`service-description-${service?.id ?? "new"}`}
          name="description"
          rows={3}
          maxLength={5000}
          className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          defaultValue={service?.description}
        />
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <div className="grid gap-2">
          <label htmlFor={`service-order-${service?.id ?? "new"}`} className="text-sm font-medium">
            Display order
          </label>
          <Input
            id={`service-order-${service?.id ?? "new"}`}
            name="displayOrder"
            type="number"
            min={0}
            step={1}
            defaultValue={service?.displayOrder ?? 0}
            className="w-32"
          />
        </div>
        <label className="mt-6 inline-flex min-h-10 items-center gap-2 text-sm">
          <input
            type="checkbox"
            name="isActive"
            defaultChecked={service?.isActive ?? false}
            className="size-4 accent-primary"
          />
          Active and publicly bookable
        </label>
      </div>
      <Feedback state={state} />
      <Button type="submit" disabled={pending} className="w-fit">
        {pending ? "Saving..." : service ? "Save service" : "Create service"}
      </Button>
    </form>
  );
}

function WeeklyWorkingHoursForm({
  workingHours,
}: {
  workingHours: SettingsData["workingHours"];
}) {
  const [state, formAction, pending] = useActionState(
    saveWorkingHoursWeekAction,
    initialState,
  );
  const hasStoredOpenDay = workingHours.some((day) => day.isOpen);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Weekly working hours</CardTitle>
        <CardDescription>
          Configure one continuous time range per weekday. The current schedule
          model does not support split shifts; days can be marked closed.
          Changes that would place an existing reserved appointment outside
          working hours are rejected.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {!hasStoredOpenDay ? (
          <p className="mb-4 text-sm text-muted-foreground">
            No open weekdays are configured. Unconfigured days are treated as
            closed; review all days before saving.
          </p>
        ) : null}
        <form action={formAction} className="grid gap-3">
          {workingHours.map((day) => (
            <fieldset
              key={day.dayOfWeek}
              className="grid gap-3 rounded-lg border border-border p-4 sm:grid-cols-[8rem_8rem_1fr_1fr] sm:items-end"
            >
              <legend className="sr-only">{daysOfWeek[day.dayOfWeek]}</legend>
              <p className="font-medium">{daysOfWeek[day.dayOfWeek]}</p>
              <label className="flex min-h-10 items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  name={`isOpen-${day.dayOfWeek}`}
                  defaultChecked={day.isOpen}
                  className="size-4 accent-primary"
                />
                Open
              </label>
              <div className="grid gap-2">
                <label htmlFor={`opening-${day.dayOfWeek}`} className="text-sm font-medium">
                  Opens
                </label>
                <Input
                  id={`opening-${day.dayOfWeek}`}
                  name={`openingTime-${day.dayOfWeek}`}
                  type="time"
                  defaultValue={day.openingTime}
                />
              </div>
              <div className="grid gap-2">
                <label htmlFor={`closing-${day.dayOfWeek}`} className="text-sm font-medium">
                  Closes
                </label>
                <Input
                  id={`closing-${day.dayOfWeek}`}
                  name={`closingTime-${day.dayOfWeek}`}
                  type="time"
                  defaultValue={day.closingTime}
                />
              </div>
            </fieldset>
          ))}
          <Feedback state={state} />
          <Button type="submit" disabled={pending} className="w-fit">
            {pending ? "Saving..." : "Save weekly hours"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

function BlockedPeriodsSection({
  blockedPeriods,
}: {
  blockedPeriods: SettingsData["blockedPeriods"];
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Blocked dates and times</CardTitle>
        <CardDescription>
          Add one-off closures or periods unavailable for booking. A new block
          cannot overlap a PENDING, CONFIRMED, or CHECKED_IN appointment.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-5">
        <BlockedPeriodForm />
        <div className="grid gap-3 border-t border-border pt-5">
          <h3 className="font-semibold">Upcoming blocked periods</h3>
          {blockedPeriods.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No upcoming blocked periods are configured.
            </p>
          ) : (
            blockedPeriods.map((period) => (
              <BlockedPeriodItem key={period.id} period={period} />
            ))
          )}
        </div>
      </CardContent>
    </Card>
  );
}

function BlockedPeriodForm() {
  const [state, formAction, pending] = useActionState(
    createBlockedPeriodAction,
    initialState,
  );

  return (
    <form action={formAction} className="grid gap-4 sm:grid-cols-2">
      <div className="grid gap-2">
        <label htmlFor="block-start-date" className="text-sm font-medium">
          Start date
        </label>
        <Input id="block-start-date" name="startDate" type="date" required />
      </div>
      <div className="grid gap-2">
        <label htmlFor="block-start-time" className="text-sm font-medium">
          Start time
        </label>
        <Input id="block-start-time" name="startTime" type="time" required />
      </div>
      <div className="grid gap-2">
        <label htmlFor="block-end-date" className="text-sm font-medium">
          End date
        </label>
        <Input id="block-end-date" name="endDate" type="date" required />
      </div>
      <div className="grid gap-2">
        <label htmlFor="block-end-time" className="text-sm font-medium">
          End time
        </label>
        <Input id="block-end-time" name="endTime" type="time" required />
      </div>
      <div className="grid gap-2 sm:col-span-2">
        <label htmlFor="block-reason" className="text-sm font-medium">
          Reason (internal, optional)
        </label>
        <Input id="block-reason" name="reason" maxLength={240} />
      </div>
      <Feedback state={state} />
      <Button type="submit" disabled={pending} className="w-fit sm:col-span-2">
        {pending ? "Adding..." : "Add blocked period"}
      </Button>
    </form>
  );
}

function BlockedPeriodItem({
  period,
}: {
  period: SettingsData["blockedPeriods"][number];
}) {
  const [state, formAction, pending] = useActionState(
    deleteBlockedPeriodAction,
    initialState,
  );
  const start = formatInTimeZone(
    period.startDateTime,
    CLINIC_TIME_ZONE,
    "EEE, d MMM yyyy h:mm a",
  );
  const end = formatInTimeZone(
    period.endDateTime,
    CLINIC_TIME_ZONE,
    "EEE, d MMM yyyy h:mm a",
  );

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-border p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="text-sm font-medium">
          {start} – {end}
        </p>
        {period.reason ? (
          <p className="mt-1 break-words text-sm text-muted-foreground">
            {period.reason}
          </p>
        ) : null}
        <Feedback state={state} />
      </div>
      <form action={formAction}>
        <input type="hidden" name="blockedPeriodId" value={period.id} />
        <Button type="submit" variant="destructive" disabled={pending}>
          {pending ? "Removing..." : "Remove"}
        </Button>
      </form>
    </div>
  );
}
