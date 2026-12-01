import { describe, expect, it } from "vitest";
import {
  assertActualLocalAdminDatabase,
  assertLocalAdminProvisioningUrl,
  isAdminProvisioningConfirmationAccepted,
  UnsafeAdminProvisioningTargetError,
} from "../src/server/auth/provisioning-safety";

describe("initial admin provisioning target checks", () => {
  it("allows only the local development database URL", () => {
    expect(() =>
      assertLocalAdminProvisioningUrl(
        "postgresql://clinic:local-test@127.0.0.1:5432/jeevan_raksha",
      ),
    ).not.toThrow();
    expect(() =>
      assertLocalAdminProvisioningUrl(
        "postgresql://clinic:local-test@127.0.0.1:5432/jeevan_raksha_test",
      ),
    ).toThrow(UnsafeAdminProvisioningTargetError);
    expect(() =>
      assertLocalAdminProvisioningUrl(
        "postgresql://clinic:local-test@db.example.invalid:5432/jeevan_raksha",
      ),
    ).toThrow(UnsafeAdminProvisioningTargetError);
  });

  it("verifies the database and server address reported by PostgreSQL", () => {
    expect(() =>
      assertActualLocalAdminDatabase("jeevan_raksha", "127.0.0.1"),
    ).not.toThrow();
    expect(() =>
      assertActualLocalAdminDatabase("jeevan_raksha", "::1"),
    ).not.toThrow();
    expect(() =>
      assertActualLocalAdminDatabase("jeevan_raksha", "127.0.0.1/32"),
    ).not.toThrow();
    expect(() =>
      assertActualLocalAdminDatabase("jeevan_raksha", "::1/128"),
    ).not.toThrow();
    expect(() =>
      assertActualLocalAdminDatabase("jeevan_raksha_test", "127.0.0.1"),
    ).toThrow(UnsafeAdminProvisioningTargetError);
    expect(() =>
      assertActualLocalAdminDatabase("jeevan_raksha", "203.0.113.10"),
    ).toThrow(UnsafeAdminProvisioningTargetError);
    expect(() =>
      assertActualLocalAdminDatabase("jeevan_raksha", "192.168.1.10/32"),
    ).toThrow(UnsafeAdminProvisioningTargetError);
    expect(() =>
      assertActualLocalAdminDatabase("jeevan_raksha", "2001:db8::1/128"),
    ).toThrow(UnsafeAdminProvisioningTargetError);
    for (const address of [
      "127.0.0.1/31",
      "::1/127",
      "127.0.0.1/128",
      "::1/32",
      "127.0.0.1/not-a-prefix",
      "127.0.0.1/32/32",
      "not-an-ip/32",
      "",
    ]) {
      expect(() =>
        assertActualLocalAdminDatabase("jeevan_raksha", address),
      ).toThrow(UnsafeAdminProvisioningTargetError);
    }
    expect(() =>
      assertActualLocalAdminDatabase("jeevan_raksha", null),
    ).toThrow(UnsafeAdminProvisioningTargetError);
  });

  it("requires typing the exact development database name", () => {
    expect(
      isAdminProvisioningConfirmationAccepted(
        "jeevan_raksha",
        "jeevan_raksha",
      ),
    ).toBe(true);
    expect(
      isAdminProvisioningConfirmationAccepted(
        "jeevan_raksha_test",
        "jeevan_raksha",
      ),
    ).toBe(false);
    expect(
      isAdminProvisioningConfirmationAccepted("yes", "jeevan_raksha"),
    ).toBe(false);
    expect(
      isAdminProvisioningConfirmationAccepted("jeevan_raksha", "production"),
    ).toBe(false);
  });
});
