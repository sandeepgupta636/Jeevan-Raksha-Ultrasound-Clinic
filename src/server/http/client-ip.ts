import { isIP } from "node:net";

export function getClientIpAddress(headers: Headers): string {
  const trustedProxyAddress = headers.get("x-real-ip")?.trim();
  return trustedProxyAddress && isIP(trustedProxyAddress)
    ? trustedProxyAddress
    : "unknown";
}
