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
