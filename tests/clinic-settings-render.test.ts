import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ClinicSettings } from "@/components/admin/clinic-settings";

describe("clinic booking settings form", () => {
  it("renders refreshed BS and enabled booking selections", () => {
    const markup = renderToStaticMarkup(
      createElement(ClinicSettings, {
        data: {
          settings: {
            defaultAppointmentDurationMinutes: 30,
            minimumAdvanceMinutes: null,
            maximumAdvanceDays: null,
            calendarDisplayPreference: "BS",
            bookingEnabled: true,
          },
          services: [],
          workingHours: Array.from({ length: 7 }, (_, dayOfWeek) => ({
            dayOfWeek,
            isOpen: false,
            openingTime: "",
            closingTime: "",
          })),
          blockedPeriods: [],
        },
      }),
    );

    expect(markup).toContain(
      '<option value="BS" selected="">Bikram Sambat (BS)</option>',
    );
    expect(markup).toContain(
      '<option value="true" selected="">Enabled</option>',
    );
  });
});
