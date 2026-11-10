// Painel X3 integration. Calls go straight from the browser (X3 allows any origin
// and blocks datacenter IPs), using the owner's own Bearer token.
export const X3_OWNER = "gustavoneo@gmail.com";
export const X3_TOKEN_KEY = "x3-token";
const BASE = "https://painelx3.digital/api";

export const isX3Owner = (email?: string | null) => (email ?? "").trim().toLowerCase() === X3_OWNER;

export interface X3Item { id: string; name: string }
export interface X3Server extends X3Item { packages: X3Item[] }
export interface X3Customer { id: string; username: string; name: string; notes: string; server: string; serverId: string; status: string; expiry: string }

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
    return {
      id: s(c.id), username: s(c.username ?? c.login ?? c.name),
      name: s(c.name ?? c.full_name ?? c.client_name ?? c.customer_name ?? c.nome ?? ""),
      notes: s(c.notes ?? c.note ?? c.observation ?? c.obs ?? c.description ?? ""),
      server: s(typeof c.server === "string" ? c.server : srv.name ?? c.server_name),
      serverId: s(srv.id ?? c.server_id ?? c.serverId),
      status: s(c.status ?? (c.enabled === false ? "inativo" : "")),
      expiry: s(c.expiry ?? c.expires_at ?? c.exp_date ?? c.expiry_date),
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
