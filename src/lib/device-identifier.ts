import { isValidMac } from "@/lib/iptv";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const isWindowsUuid = (value: string): boolean => UUID.test(value);
export const isValidDeviceIdentifier = (appId: string, value: string): boolean =>
  isValidMac(value) || (appId === "cap-player" && isWindowsUuid(value)) || (appId === "duplecast-iptv" && /^[A-Za-z0-9:-]{4,64}$/.test(value));

/** Derive Windows mode from the stored identifier, including restored backups. */
export function capLoginFields(mac: string, key: string): Record<string, string> {
  return { mac_address: mac, device_key: key, ...(isWindowsUuid(mac) ? { windows_user: "on" } : {}) };
}