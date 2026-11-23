import { z } from "zod";
import type { TrialResult } from "./sigma-trial";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Obj = any;
const s = (v: unknown) => (v == null ? "" : String(v));

export const KOFFICE_TRIAL_HOURS = [1, 2, 3, 6] as const;
export const WAREZ_TRIAL_HOURS = [1, 2, 3, 4] as const;
// Values sent by the Warez quick-test form for the P2P/Krator tabs.
export const WAREZ_DEFAULT_P2P = "64399dca5ea59e8a1de2b083";
export const WAREZ_DEFAULT_KRATOR = "1";

export const warezTrialInput = z.object({
  connectionId: z.string().uuid(),
  packageId: z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/),
  hours: z.number().int().refine((h) => (WAREZ_TRIAL_HOURS as readonly number[]).includes(h)),
  notes: z.string().trim().max(120).default(""),
});

/** Converts the panel's HTML message into plain lines. */
export function htmlToText(html: string) {
  return html
    .replace(/<br\s*\/?>/gi, "\n").replace(/<\/(p|li|div)>/gi, "\n").replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"')
    .split("\n").map((l) => l.trim()).filter(Boolean).join("\n");
}

export function parseWarezPackages(reply: unknown): { id: string; name: string }[] {
  const o = (reply ?? {}) as Obj;
  const rows: Obj[] = Array.isArray(o) ? o : Array.isArray(o.items) ? o.items : Array.isArray(o.data) ? o.data : [];
  return rows.map((p) => ({ id: s(p.id ?? p._id ?? p.package_id), name: s(p.name ?? p.package_name ?? p.title ?? p.id) }))
    .filter((p) => p.id && p.name);
}

export function parseWarezTrial(reply: unknown, m3uHost: string): TrialResult {
  const o = (reply ?? {}) as Obj;
  const d = (o.data && typeof o.data === "object" ? o.data : o) as Obj;
  const username = s(d.username), password = s(d.password);
  if (!username || !password) throw new Error("A Warez não devolveu usuário e senha do teste.");
  const m3u = `${m3uHost}/get.php?${new URLSearchParams({ username, password, type: "m3u_plus", output: "m3u8" })}`;
  return { ...(d.id ? { id: s(d.id) } : {}), username, password, m3u, dns: m3uHost, expiresAt: s(d.exp_date), server: "Warez", pkg: s(d.package_iptv ?? "") };
}

export function parseKofficeTrial(reply: unknown): TrialResult & { extra: string } {
  const d = (reply ?? {}) as Obj;
  const username = s(d.username), password = s(d.password);
  if (!username || !password) throw new Error("O painel Office não devolveu usuário e senha do teste.");
  let dns = s(d.DNS_SMARTER).replace(/\/+$/, "");
  // When the panel sends no list, assemble it from its DNS so the test is still usable.
  const m3u = s(d.M3U8 || d.M3U8_2 || d.short_M3U8)
    || (dns ? `${dns}/get.php?${new URLSearchParams({ username, password, type: "m3u_plus", output: "ts" })}` : "");
  if (!dns && m3u) try { dns = new URL(m3u).origin; } catch { /* sem DNS */ }
  return { ...(d.id ? { id: s(d.id) } : {}), username, password, m3u, dns, expiresAt: s(d.exp_date), server: "K-Office", pkg: `Teste ${s(d.test_hours)}h`, extra: htmlToText(s(d.links_franchise)) };
}

export const PROGESTOR_FAST_TRIAL_HOURS = 3;

export const PROGESTOR_DNS = "http://hprodns.top:80";

/** Flattens every scalar in a reply so credentials are found whatever the key nesting. */
function flatten(v: unknown, out: Record<string, string> = {}, depth = 0): Record<string, string> {
  if (!v || typeof v !== "object" || depth > 4) return out;
  for (const [k, x] of Object.entries(v as Obj)) {
    if (x && typeof x === "object") flatten(x, out, depth + 1);
    else if (x != null && !(k.toLowerCase() in out)) out[k.toLowerCase()] = String(x);
  }
  return out;
}

/** Reads the ProGestor quick-test reply: explicit fields or the WhatsApp-style message text. The panel does not return
 * a list; the M3U is assembled from its fixed DNS. */
export function parseProgestorTrial(reply: unknown): TrialResult & { extra: string; clientId: string } {
  const o = (reply ?? {}) as Obj;
  if (o.result && o.result !== "success") throw new Error(s(o.message ?? o.msg) || "O ProGestor recusou a criação do teste.");
  const f = flatten(o);
  const text = (typeof reply === "string" ? reply : Object.values(f).join("\n")).replace(/\r/g, "").replace(/\u00a0/g, " ");
  const field = (re: RegExp) => text.match(re)?.[1]?.trim() ?? "";
  const pick = (...keys: string[]) => keys.map((k) => f[k]).find((x) => x && x.trim()) ?? "";
  const username = pick("username", "user", "login", "usuario") || field(/Usu[aá]rio:?\*?:?\s*([^\s*<]+)/i) || field(/username=([^&\s]+)/i);
  const password = pick("password", "pass", "senha") || field(/Senha:?\*?:?\s*([^\s*<]+)/i) || field(/password=([^&\s]+)/i);
  const clientId = pick("client_id", "clientid", "cliente_id", "id_client", "id", "user_id");
  if (!username || !password) {
    if (clientId) return { username: "", password: "", m3u: "", dns: "", expiresAt: "", server: "ProGestor", pkg: "", extra: "", clientId };
    throw new Error("O ProGestor não devolveu usuário e senha do teste.");
  }
  const links = text.match(/https?:\/\/\S+get\.php\?\S+/gi) ?? [];
  const m3u = links.find((l) => /output=(?:ts|mpegts)/i.test(l)) || links[0]
    || `${PROGESTOR_DNS}/get.php?${new URLSearchParams({ username, password, type: "m3u_plus", output: "ts" })}`;
  let dns = "";
  try { dns = new URL(m3u).origin; } catch { /* sem DNS */ }
  const br = text.match(/(\d{2})\/(\d{2})\/(\d{4})\s+(\d{2}):(\d{2})/);
  const expiresAt = pick("exp_date", "expires_at", "vencimento") || (br ? `${br[3]}-${br[2]}-${br[1]}T${br[4]}:${br[5]}:00-03:00` : "");
  const downloader = field(/DOWNLOADER\*?\s*COD:?\s*(\d+)/i);
  return { username, password, m3u, dns, expiresAt, server: "ProGestor", pkg: `Teste rápido ${PROGESTOR_FAST_TRIAL_HOURS}h`,
    extra: downloader ? `Downloader: ${downloader}` : "", clientId, ...(clientId ? { id: clientId } : {}) };
}
