import { z } from "zod";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Obj = any;
const s = (v: unknown) => (v == null ? "" : String(v));
const yes = (v: unknown) => v === true || v === 1 || /^(yes|true|1|sim)$/i.test(s(v));
const list = (j: unknown): Obj[] => {
  if (Array.isArray(j)) return j;
  const o = (j ?? {}) as Obj;
  for (const k of ["data", "items", "servers", "packages"]) if (Array.isArray(o[k])) return o[k];
  if (o.data && typeof o.data === "object") return list(o.data);
  return [];
};

export type TrialPackage = { id: string; name: string; hours: number | null; connections: number; template: string };
export type TrialServer = { id: string; name: string; packages: TrialPackage[] };

/** The selected panel server is the authoritative name; never rewrite its artwork or annotations. */
export function trialServerName(name: string): string {
  return name;
}

/** Keeps server artwork in the playlist draft without exceeding the input's 30 UTF-16 units. */
export function trialDraftName(name: string): string {
  let result = "";
  for (const character of trialServerName(name)) {
    if (result.length + character.length > 30) break;
    result += character;
  }
  return result;
}

/** Preserve the panel name in both trial entry points, subject only to the input limit. */
export function trialListName(name: string): string {
  return trialDraftName(name);
}

/** Keeps only packages the panel marks as trials (is_trial YES). */
export function parseTrialServers(reply: unknown): TrialServer[] {
  return list(reply).map((server) => ({
    id: s(server.id),
    name: s(server.name ?? server.id),
    packages: list({ data: server.packages ?? server.plans ?? [] })
      .filter((p) => yes(p.is_trial ?? p.isTrial ?? p.trial))
      .map((p) => {
        const hours = Number(p.trial_hours ?? p.trial_duration ?? p.duration_hours ?? p.hours);
        return { id: s(p.id), name: s(p.name ?? p.id), hours: Number.isFinite(hours) && hours > 0 ? hours : null, connections: Math.max(1, Number(p.connections ?? p.max_connections) || 1), template: typeof p.template === "string" ? p.template : "" };
      }).filter((p) => p.id),
  })).filter((server) => server.id && server.packages.length);
}

export type TrialResult = { id?: string; username: string; password: string; m3u: string; expiresAt: string; server: string; pkg: string; dns: string };

/** Extracts only the fields the customer needs from the panel's create reply. */
export function parseTrialResult(reply: unknown): TrialResult {
  const o = (reply ?? {}) as Obj;
  const d = (o.data && typeof o.data === "object" && !Array.isArray(o.data) ? o.data : o) as Obj;
  const username = s(d.username ?? d.login), password = s(d.password ?? d.senha);
  if (!username || !password) throw new Error("O painel não devolveu usuário e senha do teste.");
  let dns = s(d.dns ?? d.host);
  // When the panel sends no list, assemble it from its DNS so the test is still usable.
  const base = /^https?:\/\//i.test(dns) ? dns.replace(/\/+$/, "") : "";
  const m3u = s(d.m3u_url ?? d.m3u ?? d.url ?? d.playlist_url)
    || (base ? `${base}/get.php?${new URLSearchParams({ username, password, type: "m3u_plus", output: "ts" })}` : "");
  if (!dns && m3u) try { dns = new URL(m3u).origin; } catch { /* sem DNS */ }
  const srv = d.server, pkg = d.package;
  return {
    ...(d.id ? { id: s(d.id) } : {}), username, password, m3u, dns,
    expiresAt: s(d.expires_at ?? d.expiry_date ?? d.exp_date),
    server: s(typeof srv === "object" && srv ? srv.name : srv ?? d.server_name),
    pkg: s(typeof pkg === "object" && pkg ? pkg.name : pkg ?? d.package_name),
  };
}

export const trialRequest = z.object({
  server_id: z.string().regex(/^[a-zA-Z0-9_-]{1,160}$/),
  package_id: z.string().regex(/^[a-zA-Z0-9_-]{1,160}$/),
  trial_hours: z.number().int().positive().max(720).optional(),
  connections: z.number().int().min(1).max(10),
  name: z.string().trim().max(120).optional(),
  whatsapp: z.string().max(30).optional(),
});

export function trialMessage(r: TrialResult, name?: string) {
  const exp = r.expiresAt ? new Date(r.expiresAt) : null;
  const when = exp && !Number.isNaN(exp.getTime()) ? exp.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "";
  return [
    name?.trim() ? `Olá, ${name.trim()}! Seu teste está pronto ✅` : "Seu teste está pronto ✅",
    "", `👤 Usuário: ${r.username}`, `🔑 Senha: ${r.password}`,
    ...(r.dns ? [`🌐 DNS: ${r.dns}`] : []),
    ...(r.m3u ? [`📺 Lista M3U: ${r.m3u}`] : []),
    ...(when ? ["", `⏰ Válido até: ${when}`] : []),
  ].join("\n");
}

export type PartnerApp = { name: string; code: string; text: string };

const fmtDate = (v: string) => { const d = new Date(v); return v && !Number.isNaN(d.getTime()) ? d.toLocaleString("pt-BR") : v; };

/** Fills the panel's package template placeholders with the generated test data. */
export function fillTemplate(template: string, r: TrialResult & { connections?: number; createdAt?: string }) {
  const map: Record<string, string> = { username: r.username, password: r.password, m3u_url: r.m3u, dns: r.dns,
    expires_at: fmtDate(r.expiresAt), created_at: fmtDate(r.createdAt ?? ""), connections: String(r.connections ?? ""), server: r.server, package: r.pkg };
  return template.replace(/\{(\w+)\}/g, (m, k: string) => (k in map ? map[k] ?? "" : m));
}

const boxLine = /^\s*[├│╰╭└┣┗|]/;
/** Reads values after the field label, never treating a panel's (Campo N) hint as data. */
function partnerField(line: string, label: string): string {
  const match = line.match(new RegExp(`${label}(?:\\s*\\(\\s*Campo\\s+\\d+\\s*\\))?(?:\\s*:\\s*|\\s+)(.+)$`, "i"));
  return match?.[1]?.trim().replace(/^\*+|\*+$/g, "").trim() ?? "";
}

/** Extracts app codes and credential-only partner blocks, excluding downloader tools. */
export function parsePartnerApps(text: string): PartnerApp[] {
  const lines = text.split(/\r?\n/), apps: PartnerApp[] = [];
  for (let i = 0; i < lines.length; i++) {
    const head = (lines[i] ?? "").trim();
    if (!head || boxLine.test(head) || /^[━─=]+$/.test(head) || !boxLine.test(lines[i + 1] ?? "")) continue;
    const body: string[] = [];
    let j = i + 1;
    while (j < lines.length) {
      const line = lines[j] ?? "";
      if (!boxLine.test(line) && !/^https?:/.test(line.trim())) break;
      body.push(line); j++;
    }
    const codeLine = body.find((l) => /c[oó]digo/i.test(l) && !/downloader|ntdown|nt down/i.test(l));
    const code = codeLine ? partnerField(codeLine, "c[oó]digo") : "";
    const hasCredentials = body.some((l) => partnerField(l, "usu[aá]rio")) && body.some((l) => partnerField(l, "senha"));
    if (code || hasCredentials) apps.push({ name: head.replace(/^[^\p{L}\p{N}]+/u, "").replace(/[:*]+$/, "").trim() || head, code, text: [head, ...body].join("\n") });
    i = j - 1;
  }
  return apps;
}

/** One clean message for individual app copying and the complete WhatsApp test message. */
export function partnerAppMessage(app: PartnerApp, credentials: Pick<TrialResult, "username" | "password">): string {
  const icon = /RX PURPLE/i.test(app.name) ? "🟣" : /MAX PRO/i.test(app.name) ? "🔵" : /IBO SMARTERS/i.test(app.name) ? "📺" : /ROKU/i.test(app.name) ? "🟢" : /PLAY STORE/i.test(app.name) ? "🍿" : "📲";
  return [`${icon} ${app.name}`, ...(app.code ? [`🔑 Código: ${app.code}`] : []), `👤 Usuário: ${credentials.username}`, `🔒 Senha: ${credentials.password}`].join("\n");
}

/** Reparse saved raw panel blocks so historical results also recover the actual app code. */
export function normalizePartnerApps(apps: PartnerApp[]): PartnerApp[] {
  return apps.map((app) => parsePartnerApps(app.text)[0] ?? app);
}

/** Picks the Portuguese filled template from GET /customers/{id}/playlist (falls back to any real one). */
export function pickPlaylistTemplate(reply: unknown): string {
  const items = list(reply).filter((i) => typeof i?.template === "string" && !/não configurou um template/i.test(i.template));
  const pt = items.find((i) => /^pt/i.test(s(i.key)));
  return s((pt ?? items[0])?.template);
}

/** Restricts parsing to the "PARCEIROS" section when the message has one. */
export function partnerSection(text: string): string {
  const lines = text.split(/\r?\n/);
  const start = lines.findIndex((l) => /parceir/i.test(l) && !boxLine.test(l));
  if (start < 0) return text;
  const isSep = (l: string) => /^[━─=]{5,}$/.test(l.trim());
  let i = start + 1;
  if (isSep(lines[i] ?? "")) i++;
  let end = i;
  while (end < lines.length && !isSep(lines[end]!)) end++;
  return lines.slice(start, end).join("\n");
}
