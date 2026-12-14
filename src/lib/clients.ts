export const CLIENTS_KEY = "toolpro.clients";

export interface Playlist { id: string; name: string; url: string; pin?: string | undefined; locked?: boolean | undefined; fromUplist?: boolean | undefined; status: "active" | "protected" | "expired" }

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

/** Edit a person's details across their selected devices without changing device data. */
export function updateClientDetails(all: Client[], ids: string[], name: string, whatsapp: string): Client[] {
  const selected = new Set(ids);
  return all.map((c) => selected.has(c.id) ? { ...c, name: name.trim(), whatsapp: whatsapp.trim() || undefined } : c);
}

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

export const TRIAL_LIMITS = { people: 5, macs: 10 };

/** During the free trial: at most 5 clients (people) and 10 MACs. Returns an error message or null. */
export function trialLimitError(all: Client[], c: Client): string | null {
  if (all.some((x) => x.id === c.id)) return null;
  const next = [...all, c];
  if (new Set(next.map(personKey)).size > TRIAL_LIMITS.people) return `No teste grátis você pode cadastrar até ${TRIAL_LIMITS.people} clientes. Ative sua assinatura para cadastro livre.`;
  if (next.length > TRIAL_LIMITS.macs) return `No teste grátis você pode cadastrar até ${TRIAL_LIMITS.macs} MACs. Ative sua assinatura para cadastro livre.`;
  return null;
}

/** True when the trial account already used all its client or MAC slots. */
export function trialLimitReached(all: Client[]): boolean {
  return new Set(all.map(personKey)).size >= TRIAL_LIMITS.people || all.length >= TRIAL_LIMITS.macs;
}

/** Compares phones by national digits (drops a complete Brazilian +55) so pasted WhatsApp numbers match saved ones. */
export function phoneDigits(phone?: string): string {
  const d = (phone ?? "").replace(/\D/g, "");
  return d.startsWith("55") && (d.length === 12 || d.length === 13) ? d.slice(2) : d;
}

/** Devices already saved for the customer with this phone (phone, not name, identifies the person). */
export function findClientsByPhone(all: Client[], phone: string): Client[] {
  const p = phoneDigits(phone);
  return p.length >= 10 ? all.filter((c) => phoneDigits(c.whatsapp) === p) : [];
}

/** Maps portal playlists, restoring the URL/PIN saved in UpLIST when the portal hides them (PIN-protected lists). */
export function mergeRemotePlaylists(local: Playlist[], remote: { id: string; name: string; url: string; protected?: boolean }[]): Playlist[] {
  const localWithUrl = local.filter((y) => y.url);
  const norm = (s: string) => s.trim().toLowerCase();
  return remote.map((x) => {
    const saved = local.find((y) => y.id === x.id)
      ?? (!x.url ? localWithUrl.find((y) => norm(y.name) === norm(x.name)) : undefined)
      ?? (!x.url && remote.length === 1 && localWithUrl.length === 1 ? localWithUrl[0] : undefined);
    const isGenericName = x.name === `Playlist ${x.id}`;
    const name = isGenericName && saved?.name ? saved.name : x.name;
    const restored = !x.url && Boolean(saved?.url);
    return { id: x.id, name, url: x.url || saved?.url || "", ...(restored && x.protected ? { fromUplist: true } : {}), locked: x.protected, status: x.protected ? "protected" as const : "active" as const, ...(saved?.pin ? { pin: saved.pin } : {}) };
  });
}
