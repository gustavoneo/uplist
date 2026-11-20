import { personKey, type Client } from "./clients";
import { matchingCustomerDevices } from "./migration-targets";

/** Never choose one person's contact when a source matches multiple people. */
export function migrationContact(clients: Client[], oldUrl: string) {
  const matches = matchingCustomerDevices(clients, oldUrl);
  if (!matches.length || new Set(matches.map(personKey)).size !== 1) return null;
  const names = [...new Set(matches.map((c) => c.name.trim()).filter(Boolean))];
  const phones = [...new Set(matches.map((c) => c.whatsapp?.trim() ?? "").filter(Boolean))];
  if (names.length > 1 || phones.length > 1) return null;
  return { name: names[0] ?? "", whatsapp: phones[0] ?? "" };
}