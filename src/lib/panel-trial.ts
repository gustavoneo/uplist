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
  const m3u = s(d.M3U8 || d.M3U8_2 || d.short_M3U8);
  let dns = s(d.DNS_SMARTER);
  if (!dns && m3u) try { dns = new URL(m3u).origin; } catch { /* sem DNS */ }
  return { ...(d.id ? { id: s(d.id) } : {}), username, password, m3u, dns, expiresAt: s(d.exp_date), server: "K-Office", pkg: `Teste ${s(d.test_hours)}h`, extra: htmlToText(s(d.links_franchise)) };
}

export const PROGESTOR_FAST_TRIAL_HOURS = 3;

/** Reads the ProGestor quick-test reply: explicit fields or the WhatsApp-style message text. */
export function parseProgestorTrial(reply: unknown): TrialResult & { extra: string; clientId: string } {
  const o = (reply ?? {}) as Obj;
  if (o.result && o.result !== "success") throw new Error(s(o.message) || "O ProGestor recusou a criação do teste.");
  const d = (o.data && typeof o.data === "object" ? o.data : o) as Obj;
  const message = s(d.message ?? o.message).replace(/\r/g, "").replace(/\u00a0/g, " ");
  const field = (re: RegExp) => message.match(re)?.[1]?.trim() ?? "";
  const username = s(d.username) || field(/Usu[aá]rio:\*?\s*([^\s*]+)/i);
  const password = s(d.password) || field(/Senha:\*?\s*([^\s*]+)/i);
  const clientId = s(d.client_id ?? d.id ?? o.client_id);
  if (!username || !password) {
    if (clientId) return { username: "", password: "", m3u: "", dns: "", expiresAt: "", server: "ProGestor", pkg: "", extra: "", clientId };
    throw new Error("O ProGestor não devolveu usuário e senha do teste.");
  }
  const links = message.match(/https?:\/\/\S+get\.php\?\S+/gi) ?? [];
  const m3u = s(d.m3u) || links.find((l) => /output=(?:ts|mpegts)/i.test(l)) || links[0] || "";
  let dns = "";
  if (m3u) try { dns = new URL(m3u).origin; } catch { /* sem DNS */ }
  const br = message.match(/(\d{2})\/(\d{2})\/(\d{4})\s+(\d{2}):(\d{2})/);
  const expiresAt = s(d.exp_date) || (br ? `${br[3]}-${br[2]}-${br[1]}T${br[4]}:${br[5]}:00-03:00` : "");
  const downloader = field(/DOWNLOADER\*?\s*COD:?\s*(\d+)/i);
  return { username, password, m3u, dns, expiresAt, server: "ProGestor", pkg: `Teste rápido ${PROGESTOR_FAST_TRIAL_HOURS}h`,
    extra: downloader ? `Downloader: ${downloader}` : "", clientId, ...(clientId ? { id: clientId } : {}) };
}
