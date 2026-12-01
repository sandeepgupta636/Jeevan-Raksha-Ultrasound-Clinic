import { describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: () => undefined,
  }),
}));

vi.mock("next/server", () => ({
  connection: async () => {},
}));

vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw new Error(`NEXT_REDIRECT:${path}`);
  },
}));

import AdminLayout from "../src/app/(admin)/admin/layout";
import {
  searchAdminPatientHistoryAction,
  searchAdminPatientsAction,
} from "../src/app/(admin)/admin/patients/actions";
import { searchAppointmentReportAction } from "../src/app/(admin)/admin/reports/actions";
import { GET } from "../src/app/api/admin/session/route";

describe("admin access guards", () => {
  it("redirects an anonymous visitor away from the dashboard layout", async () => {
    await expect(AdminLayout({ children: null })).rejects.toThrow(
      "NEXT_REDIRECT:/admin/login",
    );
  });

  it("returns 401 for an unauthenticated admin API request", async () => {
    const response = await GET(
      new Request("http://localhost/api/admin/session"),
    );
    expect(response.status).toBe(401);
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("redirects an anonymous caller before the patient search runs", async () => {
    await expect(searchAdminPatientsAction(new FormData())).rejects.toThrow(
      "NEXT_REDIRECT:/admin/login",
    );
  });

  it("redirects an anonymous caller before patient history is queried", async () => {
    await expect(
      searchAdminPatientHistoryAction(new FormData()),
    ).rejects.toThrow("NEXT_REDIRECT:/admin/login");
  });

  it("redirects an anonymous caller before appointment reports are queried", async () => {
    await expect(
      searchAppointmentReportAction(new FormData()),
    ).rejects.toThrow("NEXT_REDIRECT:/admin/login");
  });
});
