import { findManualApp } from "@/lib/app-catalog";
import { personKey, type Client } from "@/lib/clients";

/**
 * Devices allowed to receive a playlist replicated from the connected one:
 * only other devices of the SAME client (same personKey), never devices of
 * other customers, and never manual-activation apps.
 */
export function replicationTargets(clients: Client[], session: Client | null): Client[] {
  if (!session) return [];
  const owner = personKey(session);
  return clients.filter((c) => c.id !== session.id && !findManualApp(c.appId) && personKey(c) === owner);
}
