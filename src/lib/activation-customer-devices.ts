import { findApp } from "./app-catalog";
import type { Client } from "./clients";

/** Explicit catalog alias; never match apps by partial names or player families. */
export function activationDeviceAppId(slug: string): string {
  return slug === "ibo-smarters-player" ? "ibo-smarters" : slug.replace(/-vitalicio$/, "");
}
export function matchingActivationDevices(devices: Client[], slug: string) {
  const appId = activationDeviceAppId(slug);
  return devices.filter((device) => device.appId === appId && !!device.mac.trim());
}
export function activationDeviceName(device: Client) {
  return findApp(device.appId)?.name ?? device.appId;
}