import { findApp } from "@/lib/app-catalog";
import type { Client } from "@/lib/clients";

/**
 * Label for one device row (app + MAC). A person can own several apps, so
 * confirmation texts must name the device, never the client's name.
 */
export function deviceLabel(c: Pick<Client, "appId" | "mac">): string {
  const app = findApp(c.appId);
  return `${app?.name ?? c.appId} (${c.mac.toUpperCase()})`;
}
