import { isIP } from "node:net";

export const INITIAL_ADMIN_DATABASE = "jeevan_raksha";

export class UnsafeAdminProvisioningTargetError extends Error {
  constructor() {
    super(
      "Initial administrator setup is allowed only on the local jeevan_raksha development database.",
    );
    this.name = "UnsafeAdminProvisioningTargetError";
  }
}

export class AdminProvisioningConfirmationError extends Error {
  constructor() {
    super("Initial administrator setup was not confirmed; no account was created.");
    this.name = "AdminProvisioningConfirmationError";
  }
}

export function assertLocalAdminProvisioningUrl(databaseUrl: string): void {
  let url: URL;
  let databaseName: string;
  try {
    url = new URL(databaseUrl);
    databaseName = decodeURIComponent(url.pathname.replace(/^\/+/, ""));
  } catch {
    throw new UnsafeAdminProvisioningTargetError();
  }

  const hostname = url.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  const localHost =
    hostname === "localhost" ||
    hostname === "::1" ||
    (isIP(hostname) === 4 && hostname.startsWith("127."));

  if (
    !["postgres:", "postgresql:"].includes(url.protocol) ||
    databaseName !== INITIAL_ADMIN_DATABASE ||
    !localHost
  ) {
    throw new UnsafeAdminProvisioningTargetError();
  }
}

export function assertActualLocalAdminDatabase(
  databaseName: string,
  serverAddress: string | null,
): void {
  const address = normalizePostgresAddress(serverAddress);
  const loopbackAddress =
    address === "::1" ||
    (address !== undefined &&
      isIP(address) === 4 &&
      address.startsWith("127."));

  if (databaseName !== INITIAL_ADMIN_DATABASE || !loopbackAddress) {
    throw new UnsafeAdminProvisioningTargetError();
  }
}

function normalizePostgresAddress(value: string | null): string | undefined {
  if (!value) return undefined;

  const separator = value.indexOf("/");
  if (separator === -1) return isIP(value) ? value.toLowerCase() : undefined;
  if (separator !== value.lastIndexOf("/")) return undefined;

  const address = value.slice(0, separator).toLowerCase();
  const version = isIP(address);
  const expectedPrefix = version === 4 ? "32" : version === 6 ? "128" : null;
  if (!expectedPrefix || value.slice(separator + 1) !== expectedPrefix) {
    return undefined;
  }

  return address;
}

export function isAdminProvisioningConfirmationAccepted(
  answer: string,
  databaseName: string,
): boolean {
  return (
    databaseName === INITIAL_ADMIN_DATABASE &&
    answer === INITIAL_ADMIN_DATABASE
  );
}
