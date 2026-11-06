export const CLIENTS_KEY = "toolpro.clients";

export interface Playlist { id: string; name: string; url: string; pin?: string | undefined; locked?: boolean | undefined; status: "active" | "protected" | "expired" }

export interface Client {
  id: string;
  name: string;
  whatsapp?: string | undefined;
  notes?: string | undefined;
  appId: string;
  mac: string;
  key: string;
  lastAccess: number;
  playlists: Playlist[];
}

/** Same person = same phone digits (or same name when no phone). */
export function personKey(c: Pick<Client, "name" | "whatsapp">): string {
  const d = (c.whatsapp ?? "").replace(/\D/g, "");
  return d ? `tel:${d}` : `name:${c.name.trim().toLowerCase()}`;
}

export interface ClientGroup { key: string; name: string; whatsapp?: string | undefined; apps: Client[] }

export function groupClients(list: Client[]): ClientGroup[] {
  const map = new Map<string, ClientGroup>();
  for (const c of list) {
    const k = personKey(c);
    const g = map.get(k);
    if (g) g.apps.push(c);
    else map.set(k, { key: k, name: c.name, whatsapp: c.whatsapp, apps: [c] });
  }
  return [...map.values()];
}
