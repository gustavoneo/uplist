// Painel X3 integration. Calls go straight from the browser (X3 allows any origin
// and blocks datacenter IPs), using the owner's own Bearer token.
export const X3_OWNER = "gustavoneo@gmail.com";
export const X3_TOKEN_KEY = "x3-token";
const BASE = "https://painelx3.digital/api";

/** Only customers of this reseller are shown (sub-resellers are hidden). */
export const X3_RESELLER = "recargaspro";
export const isOwnCustomer = (c: { owner: string }) => !c.owner || c.owner.trim().toLowerCase() === X3_RESELLER;

export const isX3Owner = (email?: string | null) => (email ?? "").trim().toLowerCase() === X3_OWNER;

export interface X3Item { id: string; name: string }
export interface X3Server extends X3Item { packages: X3Item[] }
export interface X3Customer { id: string; username: string; name: string; notes: string; server: string; serverId: string; status: string; expiry: string; owner: string; url?: string }

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Obj = any;
const s = (v: unknown) => (v == null ? "" : String(v));
const list = (j: unknown): Obj[] => {
  if (Array.isArray(j)) return j as Obj[];
  const o = (j ?? {}) as Obj;
  for (const k of ["data", "items", "results", "servers", "customers", "packages"]) {
    const v = o[k];
    if (Array.isArray(v)) return v as Obj[];
    if (v && typeof v === "object") { const inner = list(v); if (inner.length) return inner; }
  }
  return [];
};
const item = (o: Obj): X3Item => ({ id: s(o.id ?? o.hash_id ?? o.uuid), name: s(o.name ?? o.title ?? o.label ?? o.id) });

export function parseServers(j: unknown): X3Server[] {
  return list(j).map((o) => ({ ...item(o), packages: list({ data: o.packages ?? o.plans ?? [] }).map(item) })).filter((x) => x.id);
}
export function parsePackages(j: unknown): X3Item[] { return list(j).map(item).filter((x) => x.id); }
export function parseCustomers(j: unknown): { customers: X3Customer[]; lastPage: number } {
  const o = (j ?? {}) as Obj, meta = (o.meta ?? o) as Obj;
  const customers = list(j).map((c) => {
    const srv = (c.server ?? {}) as Obj;
    const url = findM3u(c);
    return {
      id: s(c.id), username: s(c.username ?? c.login ?? c.name),
      name: s(c.name ?? c.full_name ?? c.client_name ?? c.customer_name ?? c.nome ?? ""),
      notes: s(c.notes ?? c.note ?? c.observation ?? c.obs ?? c.description ?? ""),
      server: s(typeof c.server === "string" ? c.server : srv.name ?? c.server_name),
      serverId: s(srv.id ?? c.server_id ?? c.serverId),
      status: s(c.status ?? (c.enabled === false ? "inativo" : "")),
      owner: s([c.reseller, c.owner, c.user, c.created_by, c.createdBy, c.parent].map((r: Obj) => typeof r === "string" ? r : r?.username ?? r?.name ?? r?.email).find(Boolean) ?? c.reseller_name ?? c.owner_name ?? c.reseller_username ?? ""),
      expiry: s(c.expiry ?? c.expires_at ?? c.exp_date ?? c.expiry_date),
      ...(url ? { url } : {}),
    };
  }).filter((c) => c.id);
  return { customers, lastPage: Number(meta.last_page ?? meta.lastPage ?? 1) || 1 };
}

async function call(token: string, path: string, init?: RequestInit): Promise<unknown> {
  const res = await fetch(BASE + path, {
    ...init,
    headers: { Accept: "application/json", "Content-Type": "application/json", Authorization: `Bearer ${token.replace(/^Bearer\s+/i, "").trim()}`, ...init?.headers },
  });
  const text = await res.text();
  let body: unknown = null; try { body = JSON.parse(text); } catch { /* not json */ }
  if (!res.ok) {
    const msg = s((body as Obj | null)?.message) || (res.status === 401 ? "Token inválido ou expirado" : `Erro ${res.status}`);
    throw new Error(msg);
  }
  return body;
}

export const x3 = {
  me: (t: string) => call(t, "/auth/me"),
  servers: async (t: string) => parseServers(await call(t, "/servers")),
  packages: async (t: string, serverId: string) => {
    for (const p of [`/servers/${serverId}/packages`, `/packages?serverId=${serverId}`, `/packages`]) {
      try { const r = parsePackages(await call(t, p)); if (r.length) return r; } catch { /* try next */ }
    }
    return [];
  },
  customers: async (t: string, q: { page: number; username: string; serverId: string }) => {
    const p = new URLSearchParams({ page: String(q.page), username: q.username, serverId: q.serverId, perPage: "50" });
    return parseCustomers(await call(t, `/customers?${p}`));
  },
  migrate: (t: string, customerId: string, serverId: string, packageId: string) =>
    call(t, `/customers/${customerId}/server-migration`, { method: "PUT", body: JSON.stringify({ server_id: serverId, package_id: packageId }) }),
};

/** Finds the first M3U-like link (get.php / username=) anywhere inside an X3 response. */
export function findM3u(j: unknown, depth = 0): string | null {
  if (depth > 6 || j == null) return null;
  if (typeof j === "string") return /^https?:\/\/.+(get\.php|username=)/i.test(j.trim()) ? j.trim() : null;
  if (typeof j !== "object") return null;
  for (const v of Object.values(j as Obj)) { const r = findM3u(v, depth + 1); if (r) return r; }
  return null;
}

/** New list link for a customer after migration: from the migration reply, else from the customer detail. */
export async function newM3uAfterMigration(t: string, customerId: string, reply: unknown): Promise<string | null> {
  const direct = findM3u(reply);
  if (direct) return direct;
  try { return findM3u(await call(t, `/customers/${customerId}`)); } catch { return null; }
}

/** One line of an X3 "Migração" batch (an old list imported from another server). */
export interface X3MigrationItem { id: string; username: string; password: string; expiry: string; credits: string; status: string }
export function parseMigrationItems(j: unknown): X3MigrationItem[] {
  return list(j).map((o) => ({
    id: s(o.id ?? o.hash_id), username: s(o.username ?? o.login), password: s(o.password),
    expiry: s(o.expiry ?? o.expires_at ?? o.exp_date ?? o.expiry_date), credits: s(o.credits ?? o.credit ?? o.cost ?? ""),
    status: s(o.status ?? ""),
  })).filter((x) => x.id);
}
const batchId = (j: unknown): string => { const o = (j ?? {}) as Obj; return s(o.id ?? o.data?.id ?? o.migration?.id ?? o.data?.migration?.id); };

/** X3 batch migration: import old lists (free) → list (shows credits) → approve (charges credits). */
export const x3Migration = {
  create: async (t: string, urls: string) => {
    const r = await call(t, "/customermigrations", { method: "POST", body: JSON.stringify({ urls }) });
    const id = batchId(r);
    if (!id) throw new Error("O X3 não devolveu o lote de migração");
    return { id, items: parseMigrationItems(r) };
  },
  list: async (t: string, id: string) => parseMigrationItems(await call(t, `/customermigrations/${id}/list`)),
  approve: (t: string, id: string, serverId: string, packageId: string, ids: string[]) =>
    call(t, `/customermigrations/${id}/approve`, { method: "PUT", body: JSON.stringify({ server_id: serverId, package_id: packageId, ids }) }),
};

/** After a batch approval: find the migrated customer by the old username and read its new list (new password + DNS). */
export async function m3uForUsername(t: string, username: string, reply?: unknown): Promise<string | null> {
  const direct = findM3u(reply);
  if (direct && direct.includes(`username=${username}`)) return direct;
  for (let i = 0; i < 4; i++) {
    try {
      const r = await x3.customers(t, { page: 1, username, serverId: "" });
      const c = r.customers.find((x) => x.username === username);
      if (c) { const m = await newM3uAfterMigration(t, c.id, null); if (m) return m; }
    } catch { /* retry */ }
    await new Promise((res) => setTimeout(res, 1500));
  }
  return direct;
}

/** X3 wants WhatsApp as digits with country code (55 + DDD + number). */
export const x3Whatsapp = (phone?: string) => {
  const d = (phone ?? "").replace(/\D/g, "");
  if (!d) return "";
  return d.length <= 11 ? `55${d}` : d;
};

/** Finds the UpLIST client whose saved playlist uses this X3 username. */
export function clientForUsername<T extends { playlists: { url: string }[] }>(all: T[], username: string): T | undefined {
  if (!username) return undefined;
  return all.find((c) => c.playlists.some((p) => { try { return new URL(p.url).searchParams.get("username") === username; } catch { return false; } }));
}

/** Copies name / WhatsApp / note from UpLIST into the migrated X3 customer. */
export async function syncContactToX3(t: string, username: string, info: { name?: string | undefined; whatsapp?: string | undefined; notes?: string | undefined }): Promise<boolean> {
  const body: { name?: string; whatsapp?: string; note?: string } = {};
  if (info.name?.trim()) body.name = info.name.trim();
  const w = x3Whatsapp(info.whatsapp); if (w) body.whatsapp = w;
  if (info.notes?.trim()) body.note = info.notes.trim();
  if (!Object.keys(body).length) return false;
  // Keep the full raw X3 customer object: the official panel PUTs the whole record back.
  let raw: Obj | undefined;
  for (let i = 0; i < 5 && !raw; i++) {
    try {
      const p = new URLSearchParams({ page: "1", username, serverId: "", perPage: "50" });
      raw = list(await call(t, `/customers?${p}`)).find((x: Obj) => s(x.username ?? x.login) === username && isOwnCustomer({ owner: s(x.reseller) }));
    } catch { /* retry */ }
    if (!raw) await new Promise((res) => setTimeout(res, 1500));
  }
  if (!raw?.id) return false;
  const id = s(raw.id);
  try { const d = (await call(t, `/customers/${id}`)) as Obj; const det = d?.data ?? d; if (det && typeof det === "object" && det.id) raw = { ...raw, ...det }; } catch { /* list row is enough */ }
  await call(t, `/customers/${id}`, { method: "PUT", body: JSON.stringify(x3EditBody(raw, body)) });
  // Confirm X3 actually stored it (it can answer 200 and ignore fields).
  try {
    const d = (await call(t, `/customers/${id}`)) as Obj; const after = d?.data ?? d ?? {};
    if (body.name && !s(after.name).trim()) return false;
  } catch { /* can't confirm, assume ok */ }
  return true;
}

/** Same body the official X3 edit screen sends: the full customer record with contact fields replaced. */
export function x3EditBody(raw: Record<string, unknown>, change: { name?: string; whatsapp?: string; note?: string }): Record<string, unknown> {
  return { ...raw, ...change };
}
