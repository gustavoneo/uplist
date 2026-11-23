import { z } from "zod";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Obj = any;
const s = (v: unknown) => (v == null ? "" : String(v));
const yes = (v: unknown) => v === true || v === 1 || /^(yes|true|1|sim)$/i.test(s(v));
const id = z.string().regex(/^[a-zA-Z0-9_-]{1,160}$/);
const inner = (reply: unknown): Obj => {
  const o = (reply ?? {}) as Obj;
  return o.data && typeof o.data === "object" && !Array.isArray(o.data) ? o.data : o;
};
const arr = (v: unknown): Obj[] => Array.isArray(v) ? v : v && typeof v === "object" && Array.isArray((v as Obj).data) ? (v as Obj).data : [];

export type RenewCustomer = { id: string; username: string; name: string; whatsapp: string; serverId: string; server: string; packageId: string; pkg: string; connections: number; expiresAt: string; isTrial: boolean; status: string };
export type RenewPackage = { id: string; name: string; connections: number };
export type RenewQuote = { credits: number; connections: number; days: number; pkg: string };
export type RenewResult = RenewCustomer & { m3u: string; confirmation: string };

/** Sigma/X3 GET /customers/{id}: only the fields renewal needs. */
export function parseRenewCustomer(reply: unknown): RenewCustomer {
  const d = inner(reply);
  if (!d.id || !d.username) throw new Error("O painel não devolveu o cadastro do cliente.");
  const srv = d.server, pkg = d.package;
  return {
    id: s(d.id), username: s(d.username), name: s(d.name), whatsapp: s(d.whatsapp),
    serverId: s(d.server_id ?? (typeof srv === "object" && srv ? srv.id : "")),
    server: s(typeof srv === "object" && srv ? srv.name : srv),
    packageId: s(d.package_id ?? (typeof pkg === "object" && pkg ? pkg.id : "")),
    pkg: s(typeof pkg === "object" && pkg ? pkg.name : pkg),
    connections: Math.max(1, Number(d.connections) || 1),
    expiresAt: s(d.expires_at_tz ?? d.expires_at ?? d.expiry_date),
    isTrial: yes(d.is_trial), status: s(d.status),
  };
}

/** Paid (non-trial) packages of one server from GET /servers. */
export function parseRenewPackages(reply: unknown, serverId: string): RenewPackage[] {
  const server = arr(reply).find((x) => s(x?.id) === serverId);
  if (!server) return [];
  return arr(server.packages ?? server.plans).filter((p) => p?.id && !yes(p.is_trial ?? p.isTrial ?? p.trial))
    .map((p) => ({ id: s(p.id), name: s(p.name ?? p.id), connections: Math.max(1, Number(p.connections ?? p.max_connections) || 1) }));
}

/** POST /customers/{id}/calculate-renew-credits (cost preview; changes nothing). */
export function parseRenewQuote(reply: unknown): RenewQuote {
  const d = inner(reply);
  const credits = Number(d.credits_required);
  if (!Number.isFinite(credits) || credits < 0) throw new Error("O painel não informou quantos créditos a renovação custa.");
  return { credits, connections: Number(d.connections) || 0, days: Number(d.duration_in_days) || 0, pkg: s(d.package_name) };
}

/** POST /customers/{id}/renew: the renewed customer with its new expiry. */
export function parseRenewResult(reply: unknown, customerId: string): RenewResult {
  const d = inner(reply);
  const customer = parseRenewCustomer(d);
  if (customer.id !== customerId) throw new Error("O painel respondeu com outro cliente. Confira no painel antes de tentar de novo.");
  if (!customer.expiresAt) throw new Error("O painel não confirmou o novo vencimento. Confira no painel antes de tentar de novo.");
  return { ...customer, m3u: s(d.m3u_url ?? d.m3u_url_short), confirmation: s(d.customer_renew_confirmation_template) };
}

export const renewRequest = z.object({ customerId: id, package_id: id, connections: z.number().int().min(1).max(10) });

export function renewMessage(r: RenewResult, days: number) {
  const exp = new Date(r.expiresAt);
  const when = Number.isNaN(exp.getTime()) ? r.expiresAt : exp.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
  return r.confirmation.trim() || [
    r.name ? `Olá, ${r.name}! Seu plano foi renovado ✅` : "Seu plano foi renovado ✅",
    "", `👤 Usuário: ${r.username}`, ...(r.pkg ? [`📦 Plano: ${r.pkg}${days ? ` (${days} dias)` : ""}`] : []), `🗓️ Próximo vencimento: ${when}`,
  ].join("\n");
}
